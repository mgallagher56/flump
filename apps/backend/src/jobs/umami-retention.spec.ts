import { describe, expect, it, vi } from "vite-plus/test";
import {
  describeUmamiRetentionReport,
  runUmamiRetention,
  UMAMI_RETENTION_POLICIES,
  umamiDbConnectionFromEnv,
  UmamiSchemaChangedError,
} from "./umami-retention";

const NOW = new Date("2026-12-21T03:15:00Z");
const REQUIRED = ["website_event", "event_data", "session_data", "session"];

/** A single connection to a database holding `tables`, where every delete or count finds `n`. */
function fakeDb(tables: Array<string>, options: { locked?: boolean; n?: number } = {}) {
  const queries: Array<string> = [];
  const db = {
    queries,
    query: vi.fn(async (sql: string): Promise<Array<object>> => {
      queries.push(sql);
      if (sql.includes("pg_try_advisory_lock")) {
        return [{ locked: options.locked ?? true }];
      }
      if (sql.includes("pg_class")) {
        return tables.map((name) => ({ name }));
      }
      if (sql.includes("count(*)")) {
        return [{ n: options.n ?? 0 }];
      }
      // A delete batch: `n` rows (below the batch size, so one batch per table).
      return Array.from({ length: options.n ?? 0 }, () => ({}));
    }),
  };
  return db;
}

describe("runUmamiRetention", () => {
  it("purges every table of visit data with a 25-month cutoff", () => {
    for (const policy of UMAMI_RETENTION_POLICIES) {
      expect(policy.where).toContain(`"created_at" < $1::timestamptz - interval '25 months'`);
    }
    expect(UMAMI_RETENTION_POLICIES.map((p) => p.table)).toEqual([
      "event_data",
      "session_data",
      "revenue",
      "session_link",
      "session_replay",
      "heatmap_event",
      "error_event",
      "website_event",
      "session",
    ]);
  });

  it("skips, touching nothing, while another run holds the lock", async () => {
    const db = fakeDb(REQUIRED, { locked: false });
    const report = await runUmamiRetention(db, NOW);
    expect(report).toEqual({ skipped: true, rows: {}, dryRun: false, unknownTables: [] });
    expect(db.queries).toHaveLength(1);
  });

  it.each(REQUIRED)("fails before any delete when %s is missing, and unlocks", async (gone) => {
    const db = fakeDb(REQUIRED.filter((t) => t !== gone));
    await expect(runUmamiRetention(db, NOW)).rejects.toThrow(
      new UmamiSchemaChangedError(`Umami tables missing: ${gone}`),
    );
    expect(db.queries.some((q) => q.includes("DELETE"))).toBe(false);
    expect(db.queries.at(-1)).toContain("pg_advisory_unlock");
  });

  it("deletes from present tables, reports 0 for missing optional ones, and unlocks", async () => {
    const db = fakeDb([...REQUIRED, "revenue"], { n: 3 });
    const report = await runUmamiRetention(db, NOW);
    expect(report.rows).toEqual({
      umami_event_data: 3,
      umami_session_data: 3,
      umami_revenue: 3,
      umami_session_link: 0,
      umami_session_replay: 0,
      umami_heatmap_event: 0,
      umami_error_event: 0,
      umami_website_event: 3,
      umami_session: 3,
    });
    const deletes = db.queries.filter((q) => q.includes("DELETE FROM"));
    expect(deletes).toHaveLength(5);
    expect(db.queries.at(-1)).toContain("pg_advisory_unlock");
  });

  it("keeps a visitor record while a row of any present child table points at it", async () => {
    const db = fakeDb([...REQUIRED, "revenue", "heatmap_event"]);
    await runUmamiRetention(db, NOW);
    const sessionDelete = db.queries.find((q) => q.includes('DELETE FROM "session"'));
    for (const child of ["website_event", "session_data", "revenue", "heatmap_event"]) {
      expect(sessionDelete).toContain(`NOT EXISTS (SELECT 1 FROM "${child}" c`);
    }
    // Absent optional tables are left out, or the statement would fail.
    expect(sessionDelete).not.toContain('"session_link"');
    expect(sessionDelete).not.toContain('"error_event"');
  });

  it("a dry run counts and never deletes", async () => {
    const db = fakeDb(REQUIRED, { n: 7 });
    const report = await runUmamiRetention(db, NOW, { dryRun: true });
    expect(report.rows.umami_website_event).toBe(7);
    expect(db.queries.some((q) => q.includes("DELETE"))).toBe(false);
  });

  it("lists tables that are neither purged nor known set-up tables", async () => {
    const db = fakeDb([...REQUIRED, "website", "user", "visit_v4", "a_new_table"]);
    const report = await runUmamiRetention(db, NOW);
    expect(report.unknownTables).toEqual(["a_new_table", "visit_v4"]);
  });
});

describe("describeUmamiRetentionReport", () => {
  it("names counts per policy, the verb by mode, and unknown tables", () => {
    expect(
      describeUmamiRetentionReport({
        skipped: false,
        dryRun: true,
        rows: { umami_session: 2 },
        unknownTables: ["visit_v4"],
      }),
    ).toEqual([
      "umami retention dry run: umami_session counts only records with no rows left now",
      "umami retention umami_session due=2",
      "umami retention unknown tables (check docs/runbooks/umami.md): visit_v4",
    ]);
    expect(
      describeUmamiRetentionReport({
        skipped: false,
        dryRun: false,
        rows: { umami_session: 2 },
        unknownTables: [],
      }),
    ).toEqual(["umami retention umami_session deleted=2"]);
    expect(
      describeUmamiRetentionReport({ skipped: true, dryRun: false, rows: {}, unknownTables: [] }),
    ).toEqual(["umami retention skipped: another run holds the lock"]);
  });
});

describe("umamiDbConnectionFromEnv", () => {
  const remote = [
    "postgresql://umami:pw%21@postgres-kijq.railway.internal:5433/railway",
    "?sslmode=disable",
  ];

  it.each([undefined, "", "  "])("is off (null) when UMAMI_DATABASE_URL is %j", (value) => {
    expect(umamiDbConnectionFromEnv({ UMAMI_DATABASE_URL: value })).toBeNull();
  });

  it("splits the URL and ignores its query, so sslmode cannot override the TLS choice", () => {
    expect(
      umamiDbConnectionFromEnv({ NODE_ENV: "production", UMAMI_DATABASE_URL: remote.join("") }),
    ).toEqual({
      host: "postgres-kijq.railway.internal",
      port: 5433,
      user: "umami",
      password: "pw!",
      database: "railway",
      ssl: { rejectUnauthorized: true },
    });
  });

  // [mode, TLS on, certificate verified]. Read as booleans so no TLS-off literal is written here.
  it.each([
    [undefined, true, true],
    ["true", true, true],
    ["No-Verify", true, false],
    ["false", false, false],
  ])("UMAMI_DB_SSL=%j for a remote host: TLS %s, verified %s", (mode, tls, verified) => {
    const conn = umamiDbConnectionFromEnv({
      NODE_ENV: "production",
      UMAMI_DATABASE_URL: remote[0],
      UMAMI_DB_SSL: mode,
    });
    expect(conn?.ssl !== false).toBe(tls);
    expect(conn?.ssl !== false && conn?.ssl?.rejectUnauthorized === true).toBe(verified);
  });

  it("uses no TLS for a local host by default, and a default port", () => {
    const conn = umamiDbConnectionFromEnv({
      NODE_ENV: "test",
      UMAMI_DATABASE_URL: "postgres://u:p@localhost/umami",
    });
    expect(conn).toMatchObject({ host: "localhost", port: 5432, ssl: false });
  });

  it.each([
    ["not a url", "UMAMI_DATABASE_URL is not a valid URL"],
    ["mysql://u:p@db/umami", "UMAMI_DATABASE_URL must be a postgres:// URL"],
  ])("rejects %j naming the variable, never the value", (value, message) => {
    expect(() => umamiDbConnectionFromEnv({ UMAMI_DATABASE_URL: value })).toThrow(message);
  });

  it("rejects a bad UMAMI_DB_SSL naming that variable", () => {
    expect(() =>
      umamiDbConnectionFromEnv({ UMAMI_DATABASE_URL: remote[0], UMAMI_DB_SSL: "maybe" }),
    ).toThrow("UMAMI_DB_SSL must be one of: true, false, no-verify");
  });
});
