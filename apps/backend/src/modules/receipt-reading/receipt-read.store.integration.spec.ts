import "reflect-metadata";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { ReceiptReadStore } from "./receipt-read.store";
import type { ReceiptReadLimits } from "./receipt-read.store";

// The receipt reading log and opt-in against real Postgres. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema).
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "receipt", "a"].join("_");
const OTHER = ["user", "receipt", "b"].join("_");
const LIMITS: ReceiptReadLimits = { daily: 2, atOnce: 9, spendMicroUsd: 1000, holdMicroUsd: 100 };

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "receipt reading storage (real Postgres)",
  () => {
    let ds: DataSource;
    let store: ReceiptReadStore;
    const dayStart = new Date(Date.now() - 3_600_000);

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
      store = new ReceiptReadStore(ds);
    }, 60_000);

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await ds.query(`DELETE FROM "receipt_reads"`);
      await ds.query(`DELETE FROM "consents"`);
    });

    const reserve = (userId: string, over: Partial<ReceiptReadLimits> = {}) =>
      store.reserve(userId, dayStart, { ...LIMITS, ...over });
    const rows = () =>
      ds.query(`SELECT user_id, outcome, cost_micro_usd FROM receipt_reads ORDER BY created_at`);

    it("opts in once and out, for that person only, and leaves AI answers alone", async () => {
      await ds.query(
        `INSERT INTO consents (user_id, kind, version) VALUES ($1, 'ai_answers', 'v')`,
        [PERSON],
      );
      expect(await store.isOptedIn(PERSON)).toBe(false);
      await store.setOptedIn(PERSON, true);
      await store.setOptedIn(PERSON, true);
      await store.setOptedIn(OTHER, true);
      expect(await store.isOptedIn(PERSON)).toBe(true);
      await store.setOptedIn(PERSON, false);
      expect(await store.isOptedIn(PERSON)).toBe(false);
      expect(await store.isOptedIn(OTHER)).toBe(true);
      expect(
        await ds.query(
          `SELECT kind, withdrawn_at IS NULL AS open FROM consents WHERE user_id = $1 ORDER BY kind`,
          [PERSON],
        ),
      ).toEqual([
        { kind: "ai_answers", open: true },
        { kind: "ai_receipts", open: false },
      ]);
    });

    it("holds a place at its cost, then keeps the real one", async () => {
      const held = await reserve(PERSON);
      expect(await rows()).toEqual([{ user_id: PERSON, outcome: "pending", cost_micro_usd: 100 }]);
      if (held.kind !== "reserved") {
        throw new Error("expected a reservation");
      }
      await store.finish(held.id, "read", 7);
      expect(await rows()).toEqual([{ user_id: PERSON, outcome: "read", cost_micro_usd: 7 }]);
    });

    it("counts each person's own day, from its start", async () => {
      await ds.query(
        `INSERT INTO receipt_reads (user_id, outcome, created_at) VALUES ($1, 'read', $2)`,
        [PERSON, new Date(dayStart.getTime() - 1000)],
      );
      expect((await reserve(PERSON)).kind).toBe("reserved");
      expect((await reserve(PERSON)).kind).toBe("reserved");
      expect((await reserve(PERSON)).kind).toBe("daily_limit");
      expect((await reserve(OTHER)).kind).toBe("reserved");
    });

    it("limits what one person has being read at once, leaving out finished and stale reads", async () => {
      const over = { daily: 9, atOnce: 1 };
      // Older than the 5 minutes after which a read counts as never finished.
      await ds.query(
        `INSERT INTO receipt_reads (user_id, outcome, created_at)
         VALUES ($1, 'pending', now() - interval '6 minutes')`,
        [PERSON],
      );
      const first = await reserve(PERSON, over);
      if (first.kind !== "reserved") {
        throw new Error("expected a reservation");
      }
      expect((await reserve(PERSON, over)).kind).toBe("too_many_at_once");
      expect((await reserve(OTHER, over)).kind).toBe("reserved");
      await store.finish(first.id, "read", 7);
      expect((await reserve(PERSON, over)).kind).toBe("reserved");
    });

    it("stops at the spend cap across everyone: up to it, not past it", async () => {
      expect((await reserve(PERSON, { spendMicroUsd: 200 })).kind).toBe("reserved");
      expect((await reserve(OTHER, { spendMicroUsd: 200 })).kind).toBe("reserved");
      expect((await reserve(OTHER, { spendMicroUsd: 299, daily: 9 })).kind).toBe("spend_cap");
    });

    it("lets only the allowed number through when they arrive together", async () => {
      const kinds = await Promise.all(
        Array.from({ length: 6 }, async () => (await reserve(PERSON)).kind),
      );
      expect(kinds.filter((kind) => kind === "reserved")).toHaveLength(2);
    });
  },
);
