/**
 * Retention for the self-hosted Umami (counting visits; privacy notice 0.11, cookies 0.5, ROPA
 * row 19). The notice promises visit counts are kept 25 months. Umami has no retention setting and
 * never deletes its own rows, so the backend does it: once a day, against Umami's own Postgres,
 * using the same batched delete as Flump's purge (`purgeTable` in retention.ts).
 *
 * Off unless UMAMI_DATABASE_URL is set (the owner's step, docs/runbooks/umami.md). Never touches
 * Flump's database: it opens its own short-lived connection to Umami's, and closes it after each
 * run. Safe to run twice or from several instances at once: a second pass finds nothing, and a
 * session advisory lock on Umami's database makes an overlapping run skip.
 *
 * Umami's tables change between versions (the image tag floats), so a run fails loudly when a
 * table it must purge is missing, and reports any table it does not know, so a new table holding
 * visit data cannot quietly outlive the 25 months.
 */

import { z } from "zod";
import { parseRows } from "../common/parse-rows";
import { resolveDbConfig } from "../config/db.config";
import { purgeTable } from "./retention";
import type { Queryable } from "./retention";
import type { RetentionPolicy } from "./retention-policy";

/** Privacy notice 0.11, "How long we keep it": "Counting visits: 25 months". */
const UMAMI_RETENTION_MONTHS = 25;

const PAST_RETENTION = `"created_at" < $1::timestamptz - interval '${UMAMI_RETENTION_MONTHS} months'`;

/** pg advisory lock key on Umami's database ("UMRT" in ASCII), so overlapping runs skip. */
export const UMAMI_RETENTION_LOCK_KEY = 0x55_4d_52_54;

/** A table of visit data, deleted row by row once it is past the retention period. */
interface UmamiPolicy extends RetentionPolicy {
  /** Umami versions without this table are fine; a missing required table fails the run. */
  optional?: boolean;
}

const pastRetention = (table: string, optional = false): UmamiPolicy => ({
  name: `umami_${table}`,
  table,
  where: PAST_RETENTION,
  reason: `visit data is kept ${UMAMI_RETENTION_MONTHS} months (privacy notice 0.11)`,
  optional,
});

/**
 * Every Umami table that holds rows about a visit or a visitor (Umami's prisma/schema.prisma,
 * checked 21 December 2026 against master). Children before parents; Umami declares no foreign keys
 * in the database (relationMode "prisma"), so the order only keeps a failed run tidy.
 * Flump sends page views and named events only, so the optional tables should stay empty.
 */
export const UMAMI_RETENTION_POLICIES: ReadonlyArray<UmamiPolicy> = [
  pastRetention("event_data"),
  pastRetention("session_data"),
  pastRetention("revenue", true),
  pastRetention("session_link", true),
  pastRetention("session_replay", true),
  pastRetention("heatmap_event", true),
  pastRetention("error_event", true),
  pastRetention("website_event"),
  {
    name: "umami_session",
    table: "session",
    // A visitor record goes once it is past the period and no row of any table above still points
    // at it (`withSessionGuards` adds one NOT EXISTS per table present). With the daily salt a
    // session lasts a day at most, so in practice it goes a day after its events.
    where: PAST_RETENTION,
    reason: `a visitor record is kept ${UMAMI_RETENTION_MONTHS} months, and while any of its rows remain`,
  },
];

/** Every table above with a session_id column, so a visitor record outlives all its rows. */
const SESSION_CHILD_TABLES = [
  "website_event",
  "session_data",
  "revenue",
  "session_link",
  "session_replay",
  "heatmap_event",
  "error_event",
];

/** The session policy with a NOT EXISTS for each child table this Umami has; others unchanged. */
function withSessionGuards(policy: UmamiPolicy, tables: ReadonlySet<string>): UmamiPolicy {
  if (policy.table !== "session") {
    return policy;
  }
  const guards = SESSION_CHILD_TABLES.flatMap((t) =>
    tables.has(t)
      ? [`NOT EXISTS (SELECT 1 FROM "${t}" c WHERE c."session_id" = "session"."session_id")`]
      : [],
  );
  return { ...policy, where: [policy.where, ...guards].join("\n            AND ") };
}

/**
 * Umami's own tables that hold set-up, not visits (accounts, websites, saved reports, error issue
 * titles). Listed so that a table added by a newer Umami shows up in the report as unknown.
 */
const UMAMI_KNOWN_OTHER_TABLES: ReadonlySet<string> = new Set([
  "_prisma_migrations",
  "user",
  "api_key",
  "website",
  "team",
  "team_user",
  "report",
  "annotation",
  "segment",
  "link",
  "pixel",
  "board",
  "share",
  "session_replay_saved",
  "two_factor_auth",
  "two_factor_backup_code",
  "two_factor_otp_used",
  "two_factor_rate_limit",
  "app_setting",
  "error_issue",
  "error_rate_limit",
]);

/** A table the purge must delete from is not there: Umami's schema has changed. */
export class UmamiSchemaChangedError extends Error {
  override name = "UmamiSchemaChangedError";
}

export interface UmamiRetentionReport {
  skipped: boolean;
  /**
   * Rows deleted per policy, or counted (not deleted) on a dry run. A dry run counts a visitor
   * record only once its rows are gone, so it shows fewer than a real run deletes.
   */
  rows: Record<string, number>;
  dryRun: boolean;
  /** Tables in Umami's schema that are neither purged nor known set-up tables. */
  unknownTables: Array<string>;
}

const LockedRow = z.object({ locked: z.boolean() });
const TableRow = z.object({ name: z.string() });
const CountRow = z.object({ n: z.number() });

async function listTables(db: Queryable): Promise<Set<string>> {
  const rows = parseRows(
    "umami-retention.tables",
    TableRow,
    await db.query(
      `SELECT c.relname AS name FROM pg_class c
       WHERE c.relnamespace = current_schema()::regnamespace AND c.relkind IN ('r', 'p')`,
    ),
  );
  return new Set(rows.map((row) => row.name));
}

async function countDue(db: Queryable, policy: RetentionPolicy, now: Date): Promise<number> {
  const [row] = parseRows(
    "umami-retention.count",
    CountRow,
    await db.query(`SELECT count(*)::int AS n FROM "${policy.table}" WHERE ${policy.where}`, [now]),
  );
  return row?.n ?? 0;
}

/**
 * One run against Umami's database. `db` must be a single connection, so the advisory lock and
 * the deletes share it. With `dryRun` it counts the rows due and deletes nothing.
 */
export async function runUmamiRetention(
  db: Queryable,
  now: Date = new Date(),
  options: { dryRun?: boolean } = {},
): Promise<UmamiRetentionReport> {
  const dryRun = options.dryRun ?? false;
  const [lock] = parseRows(
    "umami-retention.try-lock",
    LockedRow,
    await db.query("SELECT pg_try_advisory_lock($1) AS locked", [UMAMI_RETENTION_LOCK_KEY]),
  );
  if (!lock?.locked) {
    return { skipped: true, rows: {}, dryRun, unknownTables: [] };
  }
  try {
    const tables = await listTables(db);
    const missing = UMAMI_RETENTION_POLICIES.filter((p) => !p.optional && !tables.has(p.table));
    if (missing.length > 0) {
      // Names only: these are Umami's table names, not data.
      throw new UmamiSchemaChangedError(
        `Umami tables missing: ${missing.map((p) => p.table).join(", ")}`,
      );
    }
    const purged = new Set(UMAMI_RETENTION_POLICIES.map((p) => p.table));
    const unknownTables = [...tables]
      .filter((t) => !purged.has(t) && !UMAMI_KNOWN_OTHER_TABLES.has(t))
      .sort();
    const rows: Record<string, number> = {};
    for (const base of UMAMI_RETENTION_POLICIES) {
      const policy = withSessionGuards(base, tables);
      if (!tables.has(policy.table)) {
        rows[policy.name] = 0;
      } else {
        rows[policy.name] = dryRun
          ? await countDue(db, policy, now)
          : await purgeTable(db, policy, now);
      }
    }
    return { skipped: false, rows, dryRun, unknownTables };
  } finally {
    // A failed unlock means a dead connection, which ends the session and its lock with it: the
    // caller always closes this connection after a run.
    await db
      .query("SELECT pg_advisory_unlock($1)", [UMAMI_RETENTION_LOCK_KEY])
      .catch(() => undefined);
  }
}

/** One line per policy plus any unknown tables: names and counts only. */
export function describeUmamiRetentionReport(report: UmamiRetentionReport): Array<string> {
  if (report.skipped) {
    return ["umami retention skipped: another run holds the lock"];
  }
  const verb = report.dryRun ? "due" : "deleted";
  const note = report.dryRun
    ? ["umami retention dry run: umami_session counts only records with no rows left now"]
    : [];
  const lines = [
    ...note,
    ...Object.entries(report.rows).map(([name, n]) => `umami retention ${name} ${verb}=${n}`),
  ];
  if (report.unknownTables.length > 0) {
    lines.push(
      `umami retention unknown tables (check docs/runbooks/umami.md): ${report.unknownTables.join(", ")}`,
    );
  }
  return lines;
}

/** How to reach Umami's database, or null while UMAMI_DATABASE_URL is unset (the job is off). */
export interface UmamiDbConnection {
  host: string;
  port: number;
  user: string;
  password: string;
  database: string;
  ssl: false | { rejectUnauthorized: boolean };
}

/**
 * Reads UMAMI_DATABASE_URL and UMAMI_DB_SSL (true, false or no-verify; the same rules as DB_SSL for
 * Flump's database, via resolveDbConfig). Query parameters on the URL are ignored, as for
 * DATABASE_URL, so a `?sslmode=` cannot override the TLS choice. Errors name variables only.
 */
export function umamiDbConnectionFromEnv(
  env: Record<string, string | undefined>,
): UmamiDbConnection | null {
  const raw = env.UMAMI_DATABASE_URL?.trim();
  if (!raw) {
    return null;
  }
  let url: URL;
  try {
    url = new URL(raw);
  } catch {
    throw new Error("UMAMI_DATABASE_URL is not a valid URL");
  }
  if (url.protocol !== "postgres:" && url.protocol !== "postgresql:") {
    throw new Error("UMAMI_DATABASE_URL must be a postgres:// URL");
  }
  let ssl: ReturnType<typeof resolveDbConfig>["ssl"];
  try {
    ({ ssl } = resolveDbConfig({
      NODE_ENV: env.NODE_ENV,
      DATABASE_URL: raw,
      DB_SSL: env.UMAMI_DB_SSL?.trim().toLowerCase(),
    }));
  } catch {
    // resolveDbConfig names DB_SSL; here the variable is UMAMI_DB_SSL.
    throw new Error("UMAMI_DB_SSL must be one of: true, false, no-verify");
  }
  return {
    host: url.hostname,
    port: url.port ? Number(url.port) : 5432,
    user: decodeURIComponent(url.username),
    password: decodeURIComponent(url.password),
    database: decodeURIComponent(url.pathname.replace(/^\//, "")),
    ssl: ssl ? { rejectUnauthorized: ssl.rejectUnauthorized } : false,
  };
}

/** Limits for the job's own connection: fail fast, never hold Umami's tables for long. */
export const UMAMI_CONNECTION_LIMITS = {
  connectionTimeoutMillis: 10_000,
  statement_timeout: 60_000,
  lock_timeout: 5000,
  idle_in_transaction_session_timeout: 60_000,
  application_name: "flump-umami-retention",
} as const;
