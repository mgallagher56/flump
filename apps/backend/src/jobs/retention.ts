/**
 * The purge that applies the retention policies (BE-06; findings H12, M-PRIV2; rulings D4
 * and D5 as revised on 25 Nov 2026). The backend runs it itself, daily and shortly after boot
 * (`retention.scheduler.ts`); `retention-purge.ts` is the same purge as a command, for the optional
 * Railway cron service (`apps/backend/retention.railway.json`).
 *
 * Every policy is a DELETE (or, for `clear` policies, an UPDATE that blanks data) of rows past a
 * cutoff computed from one `now`, done in batches so no statement holds locks for long. Running it
 * twice, or two runs at once from any number of instances or triggers, is safe: a second pass finds
 * nothing to do, and a session advisory lock makes an overlapping run skip. Each completed run
 * writes the one-row `retention_runs` record (counts only).
 */

import { z } from "zod";
import { allowAuditDelete } from "../audit/audit-delete-guard";
import { parseRows } from "../common/parse-rows";
import type { RetentionPolicy } from "./retention-policy";

/**
 * One dedicated connection that runs a parameterised query: a TypeORM QueryRunner or a pg client.
 * Never a pool or a DataSource: the advisory lock and the `audit_events` batch transaction
 * (BEGIN, the delete reason, the delete, COMMIT) must all run on the same connection.
 */
export interface Queryable {
  query(sql: string, params?: Array<unknown>): Promise<unknown>;
}

/** Profiles with no authenticated request for this long are due for erasure (D4). */
const INACTIVE_ACCOUNT_WHERE = `"last_active_at" < $1::timestamptz - interval '24 months'`;

const RETENTION_BATCH_SIZE = 5000;
/** pg advisory lock key for the purge ("BE06" in ASCII), so overlapping runs skip. */
export const RETENTION_LOCK_KEY = 0x42_45_30_36;

type RetentionTrigger = "schedule" | "command";

export interface RetentionRunOptions {
  /** Who started the run, written to the last-run record. */
  trigger?: RetentionTrigger;
  /**
   * Skip (reason "recent") when the last successful run is younger than this. Checked after the
   * lock is taken, so two instances that both found a run due never run back to back.
   */
  skipIfSucceededWithinMs?: number;
}

export interface RetentionReport {
  skipped: boolean;
  /** Why a run skipped: another run holds the lock, or a run succeeded recently. */
  skipReason?: "locked" | "recent";
  deleted: Record<string, number>;
  /** Accounts past 24 months of inactivity. Reported, not erased: see the PR notes and runbook. */
  inactiveAccountsDue: number;
}

/** Row shapes of the raw queries below, as `pg` returns them (regclass as text, timestamptz as Date). */
const RegclassRow = z.object({ t: z.string().nullable() });
const AnyRow = z.object({});
const LastSuccessRow = z.object({ at: z.date().nullable() });
const LockedRow = z.object({ locked: z.boolean() });
const CountRow = z.object({ n: z.number() });

async function tableExists(db: Queryable, table: string): Promise<boolean> {
  const [row] = parseRows(
    "retention.table-exists",
    RegclassRow,
    await db.query("SELECT to_regclass($1) AS t", [`public.${table}`]),
  );
  return Boolean(row?.t);
}

async function deleteBatch(db: Queryable, policy: RetentionPolicy, now: Date): Promise<number> {
  const action = policy.clear
    ? `UPDATE "${policy.table}" SET ${policy.clear}`
    : `DELETE FROM "${policy.table}"`;
  return parseRows(
    "retention.delete-batch",
    AnyRow,
    await db.query(
      `WITH doomed AS (
         SELECT ctid FROM "${policy.table}" WHERE ${policy.where} LIMIT ${RETENTION_BATCH_SIZE}
       )
       ${action} WHERE ctid IN (SELECT ctid FROM doomed) RETURNING 1`,
      [now],
    ),
  ).length;
}

/**
 * One batch of `audit_events` in its own transaction, which declares the `retention` reason the
 * table's delete guard asks for (SEC-F). The reason is transaction-local, so it is gone at COMMIT.
 */
async function deleteAuditBatch(
  db: Queryable,
  policy: RetentionPolicy,
  now: Date,
): Promise<number> {
  await db.query("BEGIN");
  try {
    await allowAuditDelete(db, "retention");
    const deleted = await deleteBatch(db, policy, now);
    await db.query("COMMIT");
    return deleted;
  } catch (error) {
    // A failed ROLLBACK (a dead connection) must not hide the error that caused it.
    await db.query("ROLLBACK").catch(() => undefined);
    throw error;
  }
}

export async function purgeTable(
  db: Queryable,
  policy: RetentionPolicy,
  now: Date,
): Promise<number> {
  const batch = policy.guardedAuditDelete ? deleteAuditBatch : deleteBatch;
  let total = 0;
  for (;;) {
    const deleted = await batch(db, policy, now);
    total += deleted;
    if (deleted < RETENTION_BATCH_SIZE) {
      return total;
    }
  }
}

const RUNS_TABLE = "retention_runs";

/** When the last complete run finished, or null when none has (or the table is missing). */
export async function readLastRetentionSuccess(db: Queryable): Promise<Date | null> {
  if (!(await tableExists(db, RUNS_TABLE))) {
    return null;
  }
  const [row] = parseRows(
    "retention.last-success",
    LastSuccessRow,
    await db.query(`SELECT "last_success_at" AS at FROM "${RUNS_TABLE}" WHERE "id" = 1`),
  );
  return row?.at ?? null;
}

async function recordSuccess(
  db: Queryable,
  now: Date,
  trigger: RetentionTrigger,
  deleted: Record<string, number>,
  inactiveAccountsDue: number,
): Promise<void> {
  if (!(await tableExists(db, RUNS_TABLE))) {
    return;
  }
  await db.query(
    `INSERT INTO "${RUNS_TABLE}"
       ("id", "last_attempt_at", "last_outcome", "last_trigger", "last_success_at", "last_deleted", "inactive_accounts_due")
     VALUES (1, $1, 'ok', $2, $1, $3::jsonb, $4)
     ON CONFLICT ("id") DO UPDATE SET
       "last_attempt_at" = EXCLUDED."last_attempt_at", "last_outcome" = 'ok',
       "last_trigger" = EXCLUDED."last_trigger", "last_success_at" = EXCLUDED."last_success_at",
       "last_deleted" = EXCLUDED."last_deleted",
       "inactive_accounts_due" = EXCLUDED."inactive_accounts_due"`,
    [now, trigger, JSON.stringify(deleted), inactiveAccountsDue],
  );
}

/** A failed run keeps the last success (its time and counts) and marks the attempt failed. */
async function recordFailure(db: Queryable, now: Date, trigger: RetentionTrigger): Promise<void> {
  if (!(await tableExists(db, RUNS_TABLE))) {
    return;
  }
  await db.query(
    `INSERT INTO "${RUNS_TABLE}" ("id", "last_attempt_at", "last_outcome", "last_trigger")
     VALUES (1, $1, 'failed', $2)
     ON CONFLICT ("id") DO UPDATE SET
       "last_attempt_at" = EXCLUDED."last_attempt_at", "last_outcome" = 'failed',
       "last_trigger" = EXCLUDED."last_trigger"`,
    [now, trigger],
  );
}

/**
 * Applies every policy once. `db` must be a single connection (a QueryRunner or a pg client) so the
 * session advisory lock and the deletes share it.
 */
export async function runRetentionPurge(
  db: Queryable,
  now: Date,
  policies: ReadonlyArray<RetentionPolicy>,
  options: RetentionRunOptions = {},
): Promise<RetentionReport> {
  const trigger = options.trigger ?? "command";
  const lockResult: unknown = await db.query("SELECT pg_try_advisory_lock($1) AS locked", [
    RETENTION_LOCK_KEY,
  ]);
  let lock: { locked: boolean } | undefined;
  try {
    [lock] = parseRows("retention.try-lock", LockedRow, lockResult);
  } catch (error) {
    // The lock may be held even though its row did not parse: release it so later runs proceed.
    await releaseLock(db);
    throw error;
  }
  if (!lock?.locked) {
    return { skipped: true, skipReason: "locked", deleted: {}, inactiveAccountsDue: 0 };
  }
  try {
    if (options.skipIfSucceededWithinMs !== undefined) {
      const last = await readLastRetentionSuccess(db);
      if (last && now.getTime() - last.getTime() < options.skipIfSucceededWithinMs) {
        return { skipped: true, skipReason: "recent", deleted: {}, inactiveAccountsDue: 0 };
      }
    }
    try {
      const deleted: Record<string, number> = {};
      for (const policy of policies) {
        deleted[policy.name] = (await tableExists(db, policy.table))
          ? await purgeTable(db, policy, now)
          : 0;
      }
      const [due] = parseRows(
        "retention.inactive-accounts-due",
        CountRow,
        await db.query(
          `SELECT count(*)::int AS n FROM "user_profiles" WHERE ${INACTIVE_ACCOUNT_WHERE}`,
          [now],
        ),
      );
      const inactiveAccountsDue = due?.n ?? 0;
      await recordSuccess(db, now, trigger, deleted, inactiveAccountsDue);
      return { skipped: false, deleted, inactiveAccountsDue };
    } catch (error) {
      // A failure to record the failure (a dead connection) must not hide the first error.
      await recordFailure(db, now, trigger).catch(() => undefined);
      throw error;
    }
  } finally {
    await releaseLock(db);
  }
}

/** The session lock could not be released: the connection must be closed, never pooled. */
export class RetentionLockNotReleasedError extends Error {
  override name = "RetentionLockNotReleasedError";
}

/**
 * Releases the session lock. An aborted transaction (a failed ROLLBACK swallowed above) refuses
 * the unlock, so end it and try once more. If that fails too, throw: a pooled connection still
 * holding the lock would make every later run skip as "locked".
 */
async function releaseLock(db: Queryable): Promise<void> {
  const unlock = () => db.query("SELECT pg_advisory_unlock($1)", [RETENTION_LOCK_KEY]);
  try {
    await unlock();
  } catch {
    await db.query("ROLLBACK").catch(() => undefined);
    try {
      await unlock();
    } catch {
      throw new RetentionLockNotReleasedError("retention lock not released");
    }
  }
}

/**
 * Closes a query runner's connection instead of returning it to the pool, so its session (and
 * any advisory lock it holds) ends. Uses TypeORM's Postgres runner release-with-error, which tells
 * pg-pool to discard the client; retention.integration.spec.ts checks it still does.
 */
export async function discardConnection(
  runner: { release(): Promise<void> },
  error: Error,
): Promise<void> {
  const discard = (runner as { releasePostgresConnection?: (err: Error) => Promise<void> })
    .releasePostgresConnection;
  if (typeof discard === "function") {
    await discard.call(runner, error);
  } else {
    await runner.release();
  }
}

/** One line per policy plus the inactive count: names and counts only, never ids. */
export function describeRetentionReport(report: RetentionReport): Array<string> {
  if (report.skipped) {
    return [
      report.skipReason === "recent"
        ? "retention skipped: a run finished recently"
        : "retention skipped: another run holds the lock",
    ];
  }
  return [
    ...Object.entries(report.deleted).map(([name, n]) => `retention ${name} deleted=${n}`),
    `retention inactive_accounts_due=${report.inactiveAccountsDue}`,
  ];
}
