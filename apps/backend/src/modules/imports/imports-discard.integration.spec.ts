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
import { IMPORT_DISCARDED, ImportsService } from "./imports.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const NOW = new Date("2026-11-14T12:00:00.000Z");
const OWNER_ID = "owner-discard";

const isa = { ref: "isa", name: "Stocks ISA", type: "Investment" };
const balance = { accountRef: "isa", month: "2026-10", value: 1234 };
const work = (ref: string) => ({
  ref,
  kind: "work_log",
  action: "add" as const,
  fields: { date: "2026-11-02", description: ref, hoursWorked: 2, hourlyRate: 50 },
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "a person discards a waiting import (real Postgres)",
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

    const CONFLICT = { status: 409 };
    const payloadOf = async (id: string): Promise<string> =>
      must(
        (
          await ds.query<Array<{ payload: string }>>(
            `SELECT payload::text AS payload FROM import_batches WHERE id = $1`,
            [id],
          )
        )[0],
        "the batch",
      ).payload;
    const count = async (table: "accounts" | "account_details" | "work_log_entries") =>
      (await ds.query<Array<unknown>>(`SELECT 1 FROM ${table}`)).length;
    const stageBalances = (idempotencyKey: string, more?: boolean, batchId?: string) =>
      svc.stage(
        OWNER_ID,
        {
          idempotencyKey,
          ...(more !== undefined && { more }),
          ...(batchId !== undefined && { batchId }),
          accounts: batchId === undefined ? [isa] : [],
          balances: batchId === undefined ? [balance] : [],
        },
        NOW,
      );

    it("saves nothing, clears what it held, and answers the same a second time", async () => {
      const { batchId } = await stageBalances("discard-balances");
      expect(await payloadOf(batchId)).toContain("Stocks ISA");

      const done = await svc.discard(OWNER_ID, batchId, NOW);
      expect(done).toMatchObject({
        status: "expired",
        discardedAt: NOW.toISOString(),
        committedAt: null,
        rows: 2,
      });
      expect(await payloadOf(batchId)).not.toMatch(/Stocks ISA|1234/);
      expect(await svc.discard(OWNER_ID, batchId, new Date(NOW.getTime() + 60_000))).toEqual(done);

      await expect(svc.commit(OWNER_ID, batchId, { version: 1 }, NOW)).rejects.toMatchObject(
        CONFLICT,
      );
      expect([await count("accounts"), await count("account_details")]).toEqual([0, 0]);
    });

    it("discards a change set whose parts are still arriving, and refuses the next part", async () => {
      const { batchId } = await svc.stageChanges(
        OWNER_ID,
        { idempotencyKey: "discard-work-1", more: true, changes: [work("Secret-client-work")] },
        NOW,
      );
      expect(await svc.discard(OWNER_ID, batchId, NOW)).toMatchObject({
        status: "expired",
        stillArriving: false,
        mode: "changes",
      });
      expect(await payloadOf(batchId)).not.toMatch(/Secret-client-work|moreUntil/);
      await expect(
        svc.stageChanges(
          OWNER_ID,
          { batchId, idempotencyKey: "discard-work-2", changes: [work("Later")] },
          NOW,
        ),
      ).rejects.toMatchObject({ ...CONFLICT, message: IMPORT_DISCARDED });
      expect(await count("work_log_entries")).toBe(0);
    });

    it("clears the rows it refused too, and a retried part stages nothing", async () => {
      const first = {
        idempotencyKey: "discard-errors",
        accounts: [isa],
        balances: [balance, { ...balance, month: "2099-01" }],
      };
      const { batchId, validationErrors } = await svc.stage(OWNER_ID, first, NOW);
      expect(validationErrors).toHaveLength(1);
      await svc.discard(OWNER_ID, batchId, NOW);
      const again = await svc.stage(OWNER_ID, first, NOW);
      expect(again).toMatchObject({ batchId, status: "expired", validationErrors: [] });
      expect(again.discardedAt).toBe(NOW.toISOString());
      expect(await payloadOf(batchId)).not.toContain("Stocks ISA");
    });

    it("refuses a part that lands beside a discard, or clears it", async () => {
      const { batchId } = await stageBalances("discard-beside-1", true);
      await Promise.allSettled([
        svc.discard(OWNER_ID, batchId, NOW),
        stageBalances("discard-beside-2", false, batchId),
      ]);
      expect(await payloadOf(batchId)).not.toMatch(/Stocks ISA|1234/);
      expect((await svc.get(OWNER_ID, batchId, NOW)).discardedAt).toBe(NOW.toISOString());
    });

    it("frees a place among the open imports", async () => {
      const first = await stageBalances("discard-open-1");
      await stageBalances("discard-open-2");
      await stageBalances("discard-open-3");
      await expect(stageBalances("discard-open-4")).rejects.toMatchObject(CONFLICT);
      await svc.discard(OWNER_ID, first.batchId, NOW);
      expect((await stageBalances("discard-open-5")).status).toBe("staged");
    });

    it("refuses a saved or undone import, one that is not there, and leaves an expired one as it is", async () => {
      const { batchId } = await stageBalances("discard-saved");
      await svc.commit(OWNER_ID, batchId, { version: 1 }, NOW);
      await expect(svc.discard(OWNER_ID, batchId, NOW)).rejects.toMatchObject(CONFLICT);
      expect(await count("account_details")).toBe(1);
      await svc.revert(OWNER_ID, batchId, NOW);
      await expect(svc.discard(OWNER_ID, batchId, NOW)).rejects.toMatchObject(CONFLICT);

      const old = await stageBalances("discard-expired");
      const later = new Date(NOW.getTime() + 8 * 86_400_000);
      expect(await svc.discard(OWNER_ID, old.batchId, later)).toMatchObject({
        status: "expired",
        discardedAt: null,
      });
      await expect(svc.discard("someone-else", old.batchId, NOW)).rejects.toMatchObject({
        status: 404,
      });
    });

    it("either saves or discards when both land at once, never half of each", async () => {
      const { batchId } = await stageBalances("discard-race");
      const [save, drop] = await Promise.allSettled([
        svc.commit(OWNER_ID, batchId, { version: 1 }, NOW),
        svc.discard(OWNER_ID, batchId, NOW),
      ]);
      expect([save.status, drop.status].sort()).toEqual(["fulfilled", "rejected"]);
      expect(await count("account_details")).toBe(save.status === "fulfilled" ? 1 : 0);
    });
  },
);
