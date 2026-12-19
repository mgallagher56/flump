import "reflect-metadata";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { AskStore } from "./ask.store";
import type { AskLimits, AskWindow } from "./ask.store";

// The AI question storage against real Postgres: the opt-in, saved answers and the usage log's
// allowance, daily cap and spend breaker. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_test \
//     bunx vitest run src/modules/ask/ask.store.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "ask", "a"].join("_");
const OTHER = ["user", "ask", "b"].join("_");
const HASH = "c".repeat(64);
const ANSWER = {
  blocks: [
    { kind: "paragraph" as const, pieces: [{ text: "Take-home is " }, { slot: "take_home" }] },
  ],
};

// 19 Dec 2026 in London (GMT): the day began at midnight UTC.
const WINDOW: AskWindow = { monthKey: "2026-12", dayStart: new Date("2026-12-19T00:00:00.000Z") };
const LIMITS: AskLimits = { monthly: 3, daily: 10, spendMicroUsd: 5_000_000 };

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "AI question storage (real Postgres)",
  () => {
    let ds: DataSource;
    let store: AskStore;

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
      store = new AskStore(ds);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await ds.query(`DELETE FROM "ask_answers"`);
      await ds.query(`DELETE FROM "ask_usage"`);
      await ds.query(`DELETE FROM "consents"`);
    });

    /** A finished usage row written directly, at a given time. */
    const usageRow = (userId: string, outcome: string, createdAt: Date, cost = 0) =>
      ds.query(
        `INSERT INTO "ask_usage" ("user_id", "question", "month", "outcome", "cost_micro_usd", "created_at")
       VALUES ($1, 'pay-explained', '2026-12', $2, $3, $4)`,
        [userId, outcome, cost, createdAt],
      );

    it("opts in once, and opting out withdraws the consent and deletes that person's answers only", async () => {
      await store.setOptedIn(PERSON, true);
      await store.setOptedIn(PERSON, true);
      await store.setOptedIn(OTHER, true);
      expect(await store.isOptedIn(PERSON)).toBe(true);
      const open = await ds.query(
        `SELECT count(*)::int AS n FROM consents WHERE user_id = $1 AND kind = 'ai_answers' AND withdrawn_at IS NULL`,
        [PERSON],
      );
      expect(open[0].n).toBe(1);
      await store.saveAnswer(PERSON, "pay-explained", HASH, ANSWER);
      await store.saveAnswer(OTHER, "pay-explained", HASH, ANSWER);

      await store.setOptedIn(PERSON, false);
      expect(await store.isOptedIn(PERSON)).toBe(false);
      expect(await store.findAnswer(PERSON, "pay-explained", HASH)).toBeNull();
      expect(await store.findAnswer(OTHER, "pay-explained", HASH)).toEqual(ANSWER);
      // The consent is withdrawn, not deleted: the record of what was agreed stays.
      const rows = await ds.query(
        `SELECT withdrawn_at IS NOT NULL AS withdrawn FROM consents WHERE user_id = $1`,
        [PERSON],
      );
      expect(rows).toEqual([{ withdrawn: true }]);
    });

    it("saves an answer only while the person is opted in, once per set of figures", async () => {
      await store.saveAnswer(PERSON, "pay-explained", HASH, ANSWER);
      expect(await store.findAnswer(PERSON, "pay-explained", HASH)).toBeNull();
      await store.setOptedIn(PERSON, true);
      await store.saveAnswer(PERSON, "pay-explained", HASH, ANSWER);
      await store.saveAnswer(PERSON, "pay-explained", HASH, { blocks: [] });
      expect(await store.findAnswer(PERSON, "pay-explained", HASH)).toEqual(ANSWER);
      await store.deleteAnswer(PERSON, "pay-explained", HASH);
      expect(await store.findAnswer(PERSON, "pay-explained", HASH)).toBeNull();
    });

    it("counts shown and pending questions against the month, not fallbacks", async () => {
      const at = new Date("2026-12-19T10:00:00.000Z");
      await usageRow(PERSON, "shown", at);
      await usageRow(PERSON, "fallback", at);
      await usageRow(PERSON, "check_failed", at);
      await usageRow(OTHER, "shown", at);
      // 1 shown; a reservation then holds a second place.
      expect(await store.monthUsed(PERSON, WINDOW)).toBe(1);
      const held = await store.reserve(PERSON, "pay-explained", WINDOW, LIMITS);
      expect(held).toMatchObject({ kind: "reserved", used: 1 });
      expect(await store.monthUsed(PERSON, WINDOW)).toBe(2);
      if (held.kind !== "reserved") {
        throw new Error("expected a reservation");
      }
      await store.finish(held.id, {
        outcome: "fallback",
        reason: "busy",
        inputTokens: 10,
        outputTokens: 0,
        cacheReadTokens: 0,
        costMicroUsd: 20,
      });
      expect(await store.monthUsed(PERSON, WINDOW)).toBe(1);
      const [row] = await ds.query(
        `SELECT outcome, reason, input_tokens, cost_micro_usd FROM ask_usage WHERE id = $1`,
        [held.id],
      );
      expect(row).toEqual({
        outcome: "fallback",
        reason: "busy",
        input_tokens: 10,
        cost_micro_usd: 20,
      });
    });

    it("refuses the reservation at the monthly limit, and not one before", async () => {
      const at = new Date("2026-12-19T10:00:00.000Z");
      await usageRow(PERSON, "shown", at);
      await usageRow(PERSON, "shown", at);
      expect((await store.reserve(PERSON, "pay-explained", WINDOW, LIMITS)).kind).toBe("reserved");
      // 2 shown + 1 pending = 3 = the limit.
      expect(await store.reserve(PERSON, "pay-explained", WINDOW, LIMITS)).toEqual({
        kind: "monthly_limit",
      });
    });

    it("refuses at the daily cap, counting only today's questions in London", async () => {
      const limits = { ...LIMITS, monthly: 30, daily: 2 };
      // Yesterday, one millisecond before the day began: not counted.
      await usageRow(PERSON, "fallback", new Date("2026-12-18T23:59:59.999Z"));
      await usageRow(PERSON, "fallback", new Date("2026-12-19T00:00:00.000Z"));
      expect((await store.reserve(PERSON, "pay-explained", WINDOW, limits)).kind).toBe("reserved");
      expect(await store.reserve(PERSON, "pay-explained", WINDOW, limits)).toEqual({
        kind: "daily_cap",
      });
    });

    it("trips the spend breaker on everyone's spend today, at the cap and not before", async () => {
      const at = new Date("2026-12-19T10:00:00.000Z");
      const limits = { ...LIMITS, spendMicroUsd: 1000 };
      await usageRow(OTHER, "shown", at, 999);
      // Yesterday's spend does not count.
      await usageRow(OTHER, "shown", new Date("2026-12-18T10:00:00.000Z"), 5000);
      expect((await store.reserve(PERSON, "pay-explained", WINDOW, limits)).kind).toBe("reserved");
      await usageRow(OTHER, "shown", at, 1);
      expect(await store.reserve(PERSON, "pay-explained", WINDOW, limits)).toEqual({
        kind: "spend_cap",
      });
    });

    it("lets only one of two questions at once take the last place", async () => {
      const limits = { ...LIMITS, monthly: 1 };
      const results = await Promise.all([
        store.reserve(PERSON, "pay-explained", WINDOW, limits),
        store.reserve(PERSON, "tax-estimate", WINDOW, limits),
      ]);
      expect(results.map((r) => r.kind).sort()).toEqual(["monthly_limit", "reserved"]);
    });
  },
);
