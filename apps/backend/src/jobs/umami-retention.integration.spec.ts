import type { QueryRunner } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { z } from "zod";
import { parseRows } from "../common/parse-rows";
import { assertSafeTestDatabase } from "../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../testing/dbTestMode";
import { must } from "../testing/must";
import {
  runUmamiRetention,
  UMAMI_RETENTION_LOCK_KEY,
  UmamiSchemaChangedError,
} from "./umami-retention";
import { umamiDbConnectionFromEnv } from "./umami-retention";
import { runUmamiRetentionOnce, umamiDataSource } from "./umami-retention.run";

// Umami's retention on real Postgres: deletes exactly the visit rows older than 25 months, keeps
// the rest, keeps a visitor record while any of its rows remain, counts without deleting on a dry
// run, skips while another run holds the lock, and refuses a database without Umami's tables.
// Works in its own schema (a copy of the Umami tables it touches, columns trimmed to those the
// purge reads), so it never touches Flump's tables. Throwaway database only:
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:55432/flump_retention_test \
//     bunx vitest run src/jobs/umami-retention.integration.spec.ts

const SCHEMA = "umami_retention_test";
const NOW = new Date("2026-12-21T03:15:00Z");
// 25 months before NOW is 2024-11-21T03:15:00Z. The cutoff is strict: a row exactly that old stays.
const AT_CUTOFF = "2024-11-21T03:15:00Z";
const PAST_CUTOFF = "2024-11-21T03:14:59Z";
const RECENT = "2026-12-20T10:00:00Z";

const IdRow = z.object({ id: z.string() });
const LockedRow = z.object({ locked: z.boolean() });
const UnlockedRow = z.object({ unlocked: z.boolean() });
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;

/** One connection to the test database through the job's own data source. */
async function connectTo() {
  const url = must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL");
  const ds = umamiDataSource(
    must(
      umamiDbConnectionFromEnv({
        NODE_ENV: "test",
        UMAMI_DATABASE_URL: url,
        UMAMI_DB_SSL: "false",
      }),
      "connection",
    ),
  );
  await ds.initialize();
  const runner = ds.createQueryRunner();
  await runner.connect();
  return { ds, runner };
}

// Locks are released with pg_advisory_unlock, never by closing a connection: DataSource.destroy()
// resolves (pg-pool's end) before the server has ended that session, so a lock held by a closed
// connection can outlive the close for a moment (seen in CI on PR 1440).
async function tryLock(runner: QueryRunner): Promise<boolean | undefined> {
  return parseRows(
    "test.try-lock",
    LockedRow,
    await runner.query("SELECT pg_try_advisory_lock($1) AS locked", [UMAMI_RETENTION_LOCK_KEY]),
  )[0]?.locked;
}
async function unlock(runner: QueryRunner): Promise<boolean | undefined> {
  return parseRows(
    "test.unlock",
    UnlockedRow,
    await runner.query("SELECT pg_advisory_unlock($1) AS unlocked", [UMAMI_RETENTION_LOCK_KEY]),
  )[0]?.unlocked;
}

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "Umami retention (real Postgres)",
  () => {
    let conn: Awaited<ReturnType<typeof connectTo>>;
    let db: QueryRunner;

    beforeAll(async () => {
      assertSafeTestDatabase(must(process.env.TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      conn = await connectTo();
      db = conn.runner;
      await db.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`);
      await db.query(`CREATE SCHEMA ${SCHEMA}`);
      await db.query(`SET search_path TO ${SCHEMA}`);
      await db.query(`
        CREATE TABLE "session" (session_id uuid PRIMARY KEY, website_id uuid NOT NULL, created_at timestamptz(6) DEFAULT now());
        CREATE TABLE website_event (event_id uuid PRIMARY KEY, website_id uuid NOT NULL, session_id uuid NOT NULL, url_path varchar(500) NOT NULL, created_at timestamptz(6) DEFAULT now());
        CREATE TABLE event_data (event_data_id uuid PRIMARY KEY, website_id uuid NOT NULL, website_event_id uuid NOT NULL, data_key varchar(500) NOT NULL, created_at timestamptz(6) DEFAULT now());
        CREATE TABLE session_data (session_data_id uuid PRIMARY KEY, website_id uuid NOT NULL, session_id uuid NOT NULL, data_key varchar(500) NOT NULL, created_at timestamptz(6) DEFAULT now());
        CREATE TABLE revenue (revenue_id uuid PRIMARY KEY, session_id uuid NOT NULL, created_at timestamptz(6) DEFAULT now());
        CREATE TABLE website (website_id uuid PRIMARY KEY, name varchar(100), created_at timestamptz(6) DEFAULT now());
      `);
    }, 60_000);

    afterAll(async () => {
      if (conn) {
        await db.query(`DROP SCHEMA IF EXISTS ${SCHEMA} CASCADE`).catch(() => undefined);
        await conn.runner.release();
        await conn.ds.destroy();
      }
    });

    beforeEach(async () => {
      await db.query(
        `TRUNCATE "session", website_event, event_data, session_data, revenue, website`,
      );
      await db.query(`DROP TABLE IF EXISTS mystery_visits`);
      const site = uuid(900);
      await db.query(`INSERT INTO website VALUES ($1, 'flump.io', $2)`, [site, PAST_CUTOFF]);
      // Session 1: old, all its rows old. Session 2: old, but one event is recent.
      // Session 3: exactly at the cutoff. Session 4: recent.
      await db.query(
        `INSERT INTO "session" VALUES ($1, $5, $6), ($2, $5, $6), ($3, $5, $7), ($4, $5, $8)`,
        [uuid(1), uuid(2), uuid(3), uuid(4), site, PAST_CUTOFF, AT_CUTOFF, RECENT],
      );
      await db.query(
        `INSERT INTO website_event VALUES
           ($1, $6, $7, '/', $8), ($2, $6, $9, '/', $8), ($3, $6, $9, '/app', $10),
           ($4, $6, $11, '/', $12), ($5, $6, $13, '/', $10)`,
        [
          uuid(11),
          uuid(12),
          uuid(13),
          uuid(14),
          uuid(15),
          site,
          uuid(1),
          PAST_CUTOFF,
          uuid(2),
          RECENT,
          uuid(3),
          AT_CUTOFF,
          uuid(4),
        ],
      );
      await db.query(
        `INSERT INTO event_data VALUES ($1, $3, $4, 'step', $5), ($2, $3, $6, 'step', $7)`,
        [uuid(21), uuid(22), site, uuid(11), PAST_CUTOFF, uuid(13), RECENT],
      );
      await db.query(`INSERT INTO session_data VALUES ($1, $2, $3, 'k', $4)`, [
        uuid(31),
        site,
        uuid(1),
        PAST_CUTOFF,
      ]);
      await db.query(`INSERT INTO revenue VALUES ($1, $2, $3), ($4, $5, $6)`, [
        uuid(41),
        uuid(1),
        PAST_CUTOFF,
        uuid(42),
        uuid(4),
        RECENT,
      ]);
    });

    const ids = async (table: string, column: string) =>
      parseRows(
        "test.ids",
        IdRow,
        await db.query(`SELECT ${column}::text AS id FROM "${table}" ORDER BY 1`),
      ).map((r) => r.id);

    it("deletes rows older than 25 months, keeps the rest, and keeps a visitor record while its rows remain", async () => {
      const report = await runUmamiRetention(db, NOW);

      expect(report.skipped).toBe(false);
      expect(report.rows).toMatchObject({
        umami_website_event: 2, // events 11 and 12
        umami_event_data: 1, // 21
        umami_session_data: 1, // 31
        umami_revenue: 1, // 41
        umami_session: 1, // session 1; session 2 still has event 13
        // Missing optional tables count as 0.
        umami_session_link: 0,
        umami_heatmap_event: 0,
      });
      expect(await ids("website_event", "event_id")).toEqual([uuid(13), uuid(14), uuid(15)]);
      expect(await ids("event_data", "event_data_id")).toEqual([uuid(22)]);
      expect(await ids("session_data", "session_data_id")).toEqual([]);
      expect(await ids("revenue", "revenue_id")).toEqual([uuid(42)]);
      expect(await ids("session", "session_id")).toEqual([uuid(2), uuid(3), uuid(4)]);
      // Set-up tables are never touched, however old.
      expect(await ids("website", "website_id")).toEqual([uuid(900)]);
      expect(report.unknownTables).toEqual([]);
    });

    it("a second run finds nothing to delete", async () => {
      await runUmamiRetention(db, NOW);
      const again = await runUmamiRetention(db, NOW);
      expect(Object.values(again.rows).every((n) => n === 0)).toBe(true);
    });

    it("a visitor record goes once its last row has gone", async () => {
      await runUmamiRetention(db, NOW);
      // A month later event 13 (RECENT) is still young, so session 2 stays; move it past the cutoff.
      await db.query(`UPDATE website_event SET created_at = $1 WHERE event_id = $2`, [
        PAST_CUTOFF,
        uuid(13),
      ]);
      const report = await runUmamiRetention(db, NOW);
      expect(report.rows.umami_website_event).toBe(1);
      expect(report.rows.umami_event_data).toBe(0); // 22 is still recent
      expect(report.rows.umami_session).toBe(1);
      expect(await ids("session", "session_id")).toEqual([uuid(3), uuid(4)]);
    });

    it("keeps an old visitor record while a recent row of an optional table points at it", async () => {
      // Session 1 is old with only old rows, but give it a recent revenue row.
      await db.query(`INSERT INTO revenue VALUES ($1, $2, $3)`, [uuid(43), uuid(1), RECENT]);
      const report = await runUmamiRetention(db, NOW);
      expect(report.rows.umami_session).toBe(0);
      expect(await ids("session", "session_id")).toEqual([uuid(1), uuid(2), uuid(3), uuid(4)]);
    });

    it("a dry run counts the rows due and deletes nothing", async () => {
      const report = await runUmamiRetention(db, NOW, { dryRun: true });
      expect(report.dryRun).toBe(true);
      expect(report.rows).toMatchObject({
        umami_website_event: 2,
        umami_event_data: 1,
        umami_session_data: 1,
        umami_revenue: 1,
        // Counted while its rows still exist, so session 1 is not yet due.
        umami_session: 0,
      });
      expect(await ids("website_event", "event_id")).toHaveLength(5);
      expect(await ids("session", "session_id")).toHaveLength(4);
    });

    it("reports a table it does not know, by name", async () => {
      await db.query(`CREATE TABLE mystery_visits (id int)`);
      const report = await runUmamiRetention(db, NOW, { dryRun: true });
      expect(report.unknownTables).toEqual(["mystery_visits"]);
    });

    it("skips while another connection holds the lock, and releases its own after a run", async () => {
      const other = await connectTo();
      try {
        expect(await tryLock(other.runner)).toBe(true);
        const report = await runUmamiRetention(db, NOW);
        expect(report.skipped).toBe(true);
        expect(await ids("website_event", "event_id")).toHaveLength(5);
        expect(await unlock(other.runner)).toBe(true);

        expect((await runUmamiRetention(db, NOW)).skipped).toBe(false);
        // A run releases its lock itself: another session can take it at once. (The same session
        // would get it anyway, as advisory locks nest within a session.)
        expect(await tryLock(other.runner)).toBe(true);
        expect(await unlock(other.runner)).toBe(true);
      } finally {
        await other.runner.release();
        await other.ds.destroy();
      }
    });

    it("fails, deleting nothing, when a table it must purge is missing", async () => {
      await db.query(`ALTER TABLE session_data RENAME TO session_data_v2`);
      try {
        await expect(runUmamiRetention(db, NOW)).rejects.toThrow(UmamiSchemaChangedError);
        expect(await ids("website_event", "event_id")).toHaveLength(5);
      } finally {
        await db.query(`ALTER TABLE session_data_v2 RENAME TO session_data`);
      }
      // The failed run released its lock: another session can take it at once.
      const other = await connectTo();
      try {
        expect(await tryLock(other.runner)).toBe(true);
        expect(await unlock(other.runner)).toBe(true);
      } finally {
        await other.runner.release();
        await other.ds.destroy();
      }
    });

    it("refuses a database that is not Umami's (no website_event in its schema)", async () => {
      await expect(
        runUmamiRetentionOnce(
          {
            NODE_ENV: "test",
            UMAMI_DATABASE_URL: process.env.TEST_DATABASE_URL,
            UMAMI_DB_SSL: "false",
          },
          NOW,
        ),
      ).rejects.toThrow(UmamiSchemaChangedError);
    });
  },
);
