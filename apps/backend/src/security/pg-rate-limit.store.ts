import { Logger } from "@nestjs/common";
import type { DataSource, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseRows } from "../common/parse-rows";
import { rateLimitStorageKey } from "./keyed-ref";
import type { RateLimitDecision, RateLimitWindow, SharedRateLimitStore } from "./rate-limit.store";

/** Every this many hits (per process), expired rows are swept in the background. */
export const SWEEP_EVERY = 200;
/** Rows deleted per sweep, so one sweep never holds locks for long. */
const SWEEP_BATCH = 1000;

type Queryable = Pick<DataSource, "query"> | Pick<QueryRunner, "query">;

/**
 * One window, one statement. The INSERT counts the hit when the bucket is new or its window has
 * passed (rollover: count back to 1, a fresh window from now) or the count is under the limit.
 * When the window is full the ON CONFLICT ... WHERE leaves the row as it was and `up` is empty,
 * so a refused hit spends nothing. The outer SELECT reads the statement's snapshot, which is the
 * row before this INSERT: exactly the expiry a refused caller must wait for.
 *
 * $1 bucket id, $2 now (null for the database clock), $3 window ms, $4 limit.
 */
const HIT_SQL = `
WITH t AS (SELECT COALESCE($2::timestamptz, now()) AS now),
up AS (
  INSERT INTO rate_limit_buckets AS b (key, window_start, count, expires_at)
  SELECT $1, t.now, 1, t.now + $3::double precision * interval '1 millisecond' FROM t
  ON CONFLICT (key) DO UPDATE SET
    window_start = CASE WHEN b.expires_at <= EXCLUDED.window_start
      THEN EXCLUDED.window_start ELSE b.window_start END,
    count = CASE WHEN b.expires_at <= EXCLUDED.window_start THEN 1 ELSE b.count + 1 END,
    expires_at = CASE WHEN b.expires_at <= EXCLUDED.window_start
      THEN EXCLUDED.expires_at ELSE b.expires_at END
  WHERE b.expires_at <= EXCLUDED.window_start OR b.count < $4
  RETURNING count
)
SELECT (SELECT count FROM up) AS count,
       GREATEST(1, CEIL(EXTRACT(EPOCH FROM (old.expires_at - t.now))))::int AS retry
FROM t LEFT JOIN rate_limit_buckets old ON old.key = $1`;

const PEEK_SQL = `
WITH t AS (SELECT COALESCE($2::timestamptz, now()) AS now)
SELECT b.count, GREATEST(1, CEIL(EXTRACT(EPOCH FROM (b.expires_at - t.now))))::int AS retry
FROM t JOIN rate_limit_buckets b ON b.key = $1 AND b.expires_at > t.now`;

/** $1 bucket id, $2 now (null for the database clock). Never below zero, never an expired row. */
const REFUND_SQL = `
UPDATE rate_limit_buckets SET count = count - 1
WHERE key = $1 AND count > 0 AND expires_at > COALESCE($2::timestamptz, now())`;

const SWEEP_SQL = `
DELETE FROM rate_limit_buckets WHERE key IN (
  SELECT key FROM rate_limit_buckets WHERE expires_at < now() LIMIT ${SWEEP_BATCH}
)`;

/**
 * The stored row key (BE-15, N4): a keyed HMAC of the logical key and window length, never the
 * logical key itself, which holds a user id or a client address. Every caller of the shared store
 * (the per-user interceptor and the MCP limiters) goes through here.
 */
const bucketId = (key: string, w: RateLimitWindow) => rateLimitStorageKey(`${key}|${w.windowMs}`);
const at = (now: number | undefined) => (now === undefined ? null : new Date(now));

/**
 * Shared fixed-window counters in Postgres (BE-07, M10, decision D6: no Redis). Table
 * `rate_limit_buckets` (migration AddRateLimitBuckets1794632012000), one row per key and window
 * length, so limits are correct across replicas and survive a restart. Time comes from the
 * database clock, so replicas with skewed clocks still share one window.
 *
 * A single-window hit is one atomic statement. A multi-window hit (the credential policy: 15
 * minutes and a day) runs one statement per window in a transaction, in a fixed order, and rolls
 * back when any window refuses, so a refused hit spends no quota in the others.
 *
 * Rows are disposable: an expired row is reset by the next hit, and every SWEEP_EVERY hits a
 * bounded background delete removes old ones. Logical keys name a user id or an MCP client address;
 * the stored key is only their keyed hash (`rateLimitStorageKey`), and a row lives no longer than
 * its window (at most a day) plus the next sweep. Rows written before BE-15 with raw keys simply
 * expire.
 *
 * Errors propagate; the caller decides fail-open or fail-closed per bucket. That includes a
 * RowShapeError from a row that does not parse: UserRateLimitInterceptor answers 503 for the
 * fail-closed classes and falls back to memory for the rest, as for a database error. A
 * single-window hit is one autocommitted statement, so its hit is already counted when the row
 * fails to parse (it can only refuse sooner); a multi-window hit rolls back and spends nothing.
 */
export class PgRateLimitStore implements SharedRateLimitStore {
  private readonly logger = new Logger("RateLimit");
  private hits = 0;

  constructor(private readonly dataSource: DataSource) {}

  async hit(
    key: string,
    windows: ReadonlyArray<RateLimitWindow>,
    now?: number,
  ): Promise<RateLimitDecision> {
    if (++this.hits % SWEEP_EVERY === 0) {
      void this.sweep();
    }
    const ordered = [...windows].sort((a, b) => a.windowMs - b.windowMs);
    if (ordered.length === 0) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    if (ordered.length === 1) {
      const [only] = ordered as [RateLimitWindow];
      return summarise([[only, await hitOne(this.dataSource, key, only, now)]]);
    }

    const runner = this.dataSource.createQueryRunner();
    await runner.connect();
    try {
      await runner.startTransaction();
      const results: Array<[RateLimitWindow, HitRow]> = [];
      for (const w of ordered) {
        results.push([w, await hitOne(runner, key, w, now)]);
      }
      const decision = summarise(results);
      if (decision.allowed) {
        await runner.commitTransaction();
      } else {
        await runner.rollbackTransaction();
      }
      return decision;
    } catch (error) {
      if (runner.isTransactionActive) {
        await runner.rollbackTransaction().catch(() => undefined);
      }
      throw error;
    } finally {
      await runner.release();
    }
  }

  async peek(key: string, window: RateLimitWindow, now?: number): Promise<RateLimitDecision> {
    const [row] = parseRows(
      "rate-limit.peek",
      PeekRow,
      await this.dataSource.query(PEEK_SQL, [bucketId(key, window), at(now)]),
    );
    if (!row || row.count < window.limit) {
      return { allowed: true, retryAfterSeconds: 0 };
    }
    return { allowed: false, retryAfterSeconds: row.retry, exceeded: window, remaining: 0 };
  }

  async reset(key: string, window: RateLimitWindow): Promise<void> {
    await this.dataSource.query("DELETE FROM rate_limit_buckets WHERE key = $1", [
      bucketId(key, window),
    ]);
  }

  async refund(key: string, window: RateLimitWindow, now?: number): Promise<void> {
    await this.dataSource.query(REFUND_SQL, [bucketId(key, window), at(now)]);
  }

  /** Deletes up to SWEEP_BATCH expired rows. Never throws: a failed sweep waits for the next. */
  async sweep(): Promise<void> {
    try {
      await this.dataSource.query(SWEEP_SQL);
    } catch (error) {
      this.logger.warn(`rate_limit_sweep_failed: ${error instanceof Error ? error.name : "error"}`);
    }
  }
}

/**
 * HIT_SQL's row, as pg returns it: `count` is the integer column through a scalar subquery (null
 * when the window refused), `retry` an int cast of an expression (nullable as far as the driver
 * is concerned).
 */
const HitRowSchema = z.object({ count: z.number().nullable(), retry: z.number().nullable() });
type HitRow = z.output<typeof HitRowSchema>;

/** PEEK_SQL's row: the integer `count` column and an int `retry`, from an inner join. */
const PeekRow = z.object({ count: z.number(), retry: z.number() });

async function hitOne(
  db: Queryable,
  key: string,
  w: RateLimitWindow,
  now: number | undefined,
): Promise<HitRow> {
  const [row] = parseRows(
    "rate-limit.hit",
    HitRowSchema,
    await db.query(HIT_SQL, [bucketId(key, w), at(now), w.windowMs, w.limit]),
  );
  return row ?? { count: null, retry: null };
}

function summarise(results: ReadonlyArray<[RateLimitWindow, HitRow]>): RateLimitDecision {
  let blocked: { window: RateLimitWindow; retry: number } | undefined;
  let remaining = Number.POSITIVE_INFINITY;
  for (const [w, row] of results) {
    if (row.count === null) {
      const retry = Math.max(1, row.retry ?? 1);
      if (!blocked || retry > blocked.retry) {
        blocked = { window: w, retry };
      }
    } else {
      remaining = Math.min(remaining, w.limit - row.count);
    }
  }
  if (blocked) {
    return {
      allowed: false,
      retryAfterSeconds: blocked.retry,
      exceeded: blocked.window,
      remaining: 0,
    };
  }
  return {
    allowed: true,
    retryAfterSeconds: 0,
    ...(Number.isFinite(remaining) && { remaining }),
  };
}
