import "reflect-metadata";
import { DataSource } from "typeorm";
import { afterEach, beforeEach, describe, expect, it } from "vite-plus/test";
import { typeOrmOptionsFromEnv } from "../../config/typeorm.options";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { CHANGE_HANDLERS_FOR_TESTS } from "../../testing/change-handlers";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { ImportsService } from "./imports.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const NOW = new Date("2026-11-14T12:00:00.000Z");
const minutesLater = (minutes: number, ms = 0) => new Date(NOW.getTime() + minutes * 60_000 + ms);
const OWNER_ID = "owner-set-version";

const isa = { ref: "isa", name: "Stocks ISA", type: "Investment" };
const month = (value: number, at = "2026-10") => ({ accountRef: "isa", month: at, value });
const work = (ref: string) => ({
  ref,
  kind: "work_log",
  action: "add" as const,
  fields: { date: "2026-11-02", description: ref, hoursWorked: 2, hourlyRate: 50 },
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "a save covers only the set the person was shown (real Postgres)",
  { timeout: 60_000 },
  () => {
    let ds: DataSource;
    let svc: ImportsService;

    beforeEach(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      const options = typeOrmOptionsFromEnv({
        NODE_ENV: "test",
        DATABASE_URL: TEST_DATABASE_URL,
      });
      if (options.type !== "postgres") {
        throw new Error("the test database is Postgres");
      }
      ds = new DataSource({
        ...options,
        type: "postgres",
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
      svc = new ImportsService(ds, CHANGE_HANDLERS_FOR_TESTS, ALL_AREAS_ON, allowAllPlanService());
    });

    afterEach(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    const saved = async (): Promise<Array<number>> =>
      (
        await ds.query<Array<{ value: number }>>(
          `SELECT value::float AS value FROM account_details WHERE user_id = $1 ORDER BY year, month`,
          [OWNER_ID],
        )
      ).map((r) => r.value);

    const workSaved = async (): Promise<Array<string>> =>
      (
        await ds.query<Array<{ description: string }>>(
          `SELECT description FROM work_log_entries WHERE user_id = $1 ORDER BY description`,
          [OWNER_ID],
        )
      ).map((r) => r.description);

    const versionShown = async (id: string) => (await svc.preview(OWNER_ID, id, {}, NOW)).version;

    it("refuses balances that arrived after the page was read, then saves the set read again", async () => {
      const first = await svc.stage(
        OWNER_ID,
        { idempotencyKey: "version-first", accounts: [isa], balances: [month(1000)] },
        NOW,
      );
      const seen = await versionShown(first.batchId);
      await svc.stage(
        OWNER_ID,
        {
          batchId: first.batchId,
          idempotencyKey: "version-second",
          accounts: [],
          balances: [month(77, "2026-09")],
        },
        NOW,
      );

      await expect(
        svc.commit(OWNER_ID, first.batchId, { version: seen }, NOW),
      ).rejects.toMatchObject({ status: 409, response: { code: "import_changed" } });
      expect(await saved()).toEqual([]);

      await svc.commit(
        OWNER_ID,
        first.batchId,
        { version: await versionShown(first.batchId) },
        NOW,
      );
      expect(await saved()).toEqual([77, 1000]);
    });

    it("refuses a set of the same size whose value was replaced by a later part", async () => {
      const first = await svc.stage(
        OWNER_ID,
        { idempotencyKey: "version-first", accounts: [isa], balances: [month(1000)] },
        NOW,
      );
      const seen = await versionShown(first.batchId);
      await svc.stage(
        OWNER_ID,
        {
          batchId: first.batchId,
          idempotencyKey: "version-second",
          accounts: [],
          balances: [month(9000)],
        },
        NOW,
      );
      await expect(
        svc.commit(OWNER_ID, first.batchId, { version: seen }, NOW),
      ).rejects.toMatchObject({ response: { code: "import_changed" } });
      expect(await saved()).toEqual([]);
    });

    it("refuses a change set that grew, and one saved with no version", async () => {
      const first = await svc.stageChanges(
        OWNER_ID,
        { idempotencyKey: "version-first", changes: [work("a")] },
        NOW,
      );
      const seen = await versionShown(first.batchId);
      await svc.stageChanges(
        OWNER_ID,
        { batchId: first.batchId, idempotencyKey: "version-second", changes: [work("b")] },
        NOW,
      );
      for (const version of [seen, undefined]) {
        await expect(
          svc.commit(OWNER_ID, first.batchId, { version, rows: ["a"] }, NOW),
        ).rejects.toMatchObject({ status: 409, response: { code: "import_changed" } });
      }
      expect(await workSaved()).toEqual([]);
      const version = await versionShown(first.batchId);
      await svc.commit(OWNER_ID, first.batchId, { version, rows: ["a", "b"] }, NOW);
      expect(await workSaved()).toEqual(["a", "b"]);
    });

    it("shows what a new mortgage is saved with, then saves it, and refuses it on other types", async () => {
      const details = { interestRate: 4.5, repaymentType: "interest-only" as const };
      const home = { ref: "home", name: "Home loan", type: "Mortgage", details };
      const { batchId } = await svc.stage(
        OWNER_ID,
        { idempotencyKey: "version-first", accounts: [home], balances: [] },
        NOW,
      );
      const shown = await svc.preview(OWNER_ID, batchId, {}, NOW);
      expect(shown.accounts).toMatchObject([{ ref: "home", details }]);
      await svc.commit(OWNER_ID, batchId, { version: shown.version }, NOW);
      const left = await ds.query<Array<object>>(
        `SELECT interest_rate::float AS rate, repayment_type AS type FROM accounts`,
      );
      expect(left).toEqual([{ rate: 4.5, type: "interest-only" }]);
      await expect(
        svc.stage(
          OWNER_ID,
          {
            idempotencyKey: "version-other",
            accounts: [{ ...isa, details: { repaymentType: "repayment" } }],
            balances: [],
          },
          NOW,
        ),
      ).rejects.toMatchObject({ status: 400 });
    });

    it("does not move the version when a part is sent again", async () => {
      const part = { idempotencyKey: "version-first", accounts: [isa], balances: [month(1000)] };
      const first = await svc.stage(OWNER_ID, part, NOW);
      const seen = await versionShown(first.batchId);
      await svc.stage(OWNER_ID, part, NOW);
      expect(await versionShown(first.batchId)).toBe(seen);
    });

    it("refuses a set still arriving until its last part comes", async () => {
      const first = await svc.stageChanges(
        OWNER_ID,
        { idempotencyKey: "version-first", more: true, changes: [work("a")] },
        NOW,
      );
      expect(first.stillArriving).toBe(true);
      const shown = await svc.preview(OWNER_ID, first.batchId, {}, NOW);
      expect(shown.stillArriving).toBe(true);
      await expect(
        svc.commit(OWNER_ID, first.batchId, { version: shown.version, rows: ["a"] }, NOW),
      ).rejects.toMatchObject({ status: 409, response: { code: "import_still_arriving" } });
      expect(await workSaved()).toEqual([]);

      const last = await svc.stageChanges(
        OWNER_ID,
        { batchId: first.batchId, idempotencyKey: "version-second", changes: [work("b")] },
        NOW,
      );
      expect(last.stillArriving).toBe(false);
      const version = await versionShown(first.batchId);
      await svc.commit(OWNER_ID, first.batchId, { version, rows: ["a", "b"] }, NOW);
      expect(await workSaved()).toEqual(["a", "b"]);
    });

    it("stops waiting 10 minutes after the latest part that promised more", async () => {
      const first = await svc.stage(
        OWNER_ID,
        { idempotencyKey: "version-first", more: true, accounts: [isa], balances: [month(1000)] },
        NOW,
      );
      const version = await versionShown(first.batchId);
      const at = async (when: Date) => (await svc.get(OWNER_ID, first.batchId, when)).stillArriving;
      expect(await at(minutesLater(10, -1))).toBe(true);
      expect(await at(minutesLater(10))).toBe(false);
      await expect(
        svc.commit(OWNER_ID, first.batchId, { version }, minutesLater(10, -1)),
      ).rejects.toMatchObject({ response: { code: "import_still_arriving" } });
      await svc.commit(OWNER_ID, first.batchId, { version }, minutesLater(10));
      expect(await saved()).toEqual([1000]);
    });

    it("stops waiting an hour after the set was started, however often more is promised", async () => {
      const first = await svc.stage(
        OWNER_ID,
        { idempotencyKey: "version-first", more: true, accounts: [isa], balances: [month(1000)] },
        NOW,
      );
      for (const minutes of [9, 55]) {
        await svc.stage(
          OWNER_ID,
          {
            batchId: first.batchId,
            idempotencyKey: `version-at-${minutes}`,
            more: true,
            accounts: [],
            balances: [month(minutes)],
          },
          minutesLater(minutes),
        );
      }
      const at = async (when: Date) => (await svc.get(OWNER_ID, first.batchId, when)).stillArriving;
      expect(await at(minutesLater(60, -1))).toBe(true);
      expect(await at(minutesLater(60))).toBe(false);
    });

    it.each(["expired", "saved"])("keeps no arrival time on a set once it is %s", async (end) => {
      const { batchId } = await svc.stageChanges(
        OWNER_ID,
        { idempotencyKey: "version-first", more: true, changes: [work("a")] },
        NOW,
      );
      if (end === "expired") {
        await svc.get(OWNER_ID, batchId, minutesLater(8 * 24 * 60));
      } else {
        await svc.commit(
          OWNER_ID,
          batchId,
          { version: await versionShown(batchId), rows: ["a"] },
          minutesLater(10),
        );
      }
      const left = await ds.query<Array<{ status: string; kept: boolean }>>(
        `SELECT status, payload ? 'moreUntil' AS kept FROM import_batches`,
      );
      expect(left).toEqual([{ status: end === "saved" ? "committed" : "expired", kept: false }]);
    });
  },
);
