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
    { kind: "paragraph" as const, pieces: [{ text: "Left over is " }, { slot: "left_over" }] },
  ],
};

// 19 Dec 2026 in London (GMT): the day began at midnight UTC.
const WINDOW: AskWindow = { monthKey: "2026-12", dayStart: new Date("2026-12-19T00:00:00.000Z") };
const LIMITS: AskLimits = { monthly: 3, daily: 10, spendMicroUsd: 5_000_000, holdMicroUsd: 100 };
const OTHER_HASH = "d".repeat(64);

/** That many seconds before now, by this machine's clock (the database's, in these tests). */
const ago = (seconds: number) => new Date(Date.now() - seconds * 1000);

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
       VALUES ($1, 'budget-improve', '2026-12', $2, $3, $4)`,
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
      await store.saveAnswer(PERSON, "budget-improve", HASH, ANSWER);
      await store.saveAnswer(OTHER, "budget-improve", HASH, ANSWER);

      await store.setOptedIn(PERSON, false);
      expect(await store.isOptedIn(PERSON)).toBe(false);
      expect(await store.findAnswer(PERSON, "budget-improve", HASH)).toBeNull();
      expect(await store.findAnswer(OTHER, "budget-improve", HASH)).toEqual(ANSWER);
      // The consent is withdrawn, not deleted: the record of what was agreed stays.
      const rows = await ds.query(
        `SELECT withdrawn_at IS NOT NULL AS withdrawn FROM consents WHERE user_id = $1`,
        [PERSON],
      );
      expect(rows).toEqual([{ withdrawn: true }]);
    });

    it("saves an answer only while the person is opted in, once per set of figures", async () => {
      await store.saveAnswer(PERSON, "budget-improve", HASH, ANSWER);
      expect(await store.findAnswer(PERSON, "budget-improve", HASH)).toBeNull();
      await store.setOptedIn(PERSON, true);
      await store.saveAnswer(PERSON, "budget-improve", HASH, ANSWER);
      await store.saveAnswer(PERSON, "budget-improve", HASH, { blocks: [] });
      expect(await store.findAnswer(PERSON, "budget-improve", HASH)).toEqual(ANSWER);
      await store.deleteAnswer(PERSON, "budget-improve", HASH);
      expect(await store.findAnswer(PERSON, "budget-improve", HASH)).toBeNull();
    });

    it("counts shown and pending questions against the month, not fallbacks", async () => {
      const at = new Date("2026-12-19T10:00:00.000Z");
      await usageRow(PERSON, "shown", at);
      await usageRow(PERSON, "fallback", at);
      await usageRow(PERSON, "check_failed", at);
      await usageRow(OTHER, "shown", at);
      // 1 shown; a reservation then holds a second place.
      expect(await store.monthUsed(PERSON, WINDOW)).toBe(1);
      const held = await store.reserve(PERSON, "budget-improve", HASH, WINDOW, LIMITS);
      expect(held).toMatchObject({ kind: "reserved", used: 1 });
      expect(await store.monthUsed(PERSON, WINDOW)).toBe(2);
      if (held.kind !== "reserved") {
        throw new Error("expected a reservation");
      }
      await store.finish(
        held.id,
        {
          outcome: "fallback",
          reason: "busy",
          inputTokens: 10,
          outputTokens: 0,
          cacheReadTokens: 0,
          costMicroUsd: 20,
        },
        null,
      );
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
      expect((await store.reserve(PERSON, "budget-improve", HASH, WINDOW, LIMITS)).kind).toBe(
        "reserved",
      );
      // 2 shown + 1 pending = 3 = the limit.
      expect(await store.reserve(PERSON, "budget-keep-to", HASH, WINDOW, LIMITS)).toEqual({
        kind: "monthly_limit",
      });
    });

    it("refuses at the daily cap, counting only today's questions in London", async () => {
      const limits = { ...LIMITS, monthly: 30, daily: 2 };
      // Yesterday, one millisecond before the day began: not counted.
      await usageRow(PERSON, "fallback", new Date("2026-12-18T23:59:59.999Z"));
      await usageRow(PERSON, "fallback", new Date("2026-12-19T00:00:00.000Z"));
      expect((await store.reserve(PERSON, "budget-improve", HASH, WINDOW, limits)).kind).toBe(
        "reserved",
      );
      expect(await store.reserve(PERSON, "budget-keep-to", HASH, WINDOW, limits)).toEqual({
        kind: "daily_cap",
      });
    });

    it("trips the spend breaker when today's spend and the hold would pass the cap", async () => {
      const at = new Date("2026-12-19T10:00:00.000Z");
      // Cap 1,000, hold 100: 900 spent + 100 = 1,000 is at the cap and passes; 901 does not.
      const limits = { ...LIMITS, monthly: 30, spendMicroUsd: 1000 };
      await usageRow(OTHER, "shown", at, 899);
      // Yesterday's spend does not count.
      await usageRow(OTHER, "shown", new Date("2026-12-18T10:00:00.000Z"), 5000);
      await usageRow(OTHER, "shown", at, 1);
      expect((await store.reserve(PERSON, "budget-improve", HASH, WINDOW, limits)).kind).toBe(
        "reserved",
      );
      // The pending row is held at 100: 900 + 100 = 1,000 now spent, and the next hold passes it.
      const [held] = await ds.query(
        `SELECT cost_micro_usd FROM ask_usage WHERE user_id = $1 AND outcome = 'pending'`,
        [PERSON],
      );
      expect(held).toEqual({ cost_micro_usd: 100 });
      expect(await store.reserve(OTHER, "budget-improve", HASH, WINDOW, limits)).toEqual({
        kind: "spend_cap",
      });
    });

    it("makes another person's question wait while one is reserving the last of the spend", async () => {
      // Room for exactly one hold of 100 under a cap of 100.
      const limits = { ...LIMITS, spendMicroUsd: 100 };
      // Another reservation mid-way: it holds the spend lock and has inserted its hold, not yet
      // committed. Without the lock this one would read a total of 0 and reserve too.
      const other = ds.createQueryRunner();
      await other.connect();
      await other.startTransaction();
      try {
        await other.query(`SELECT pg_advisory_xact_lock(hashtext('ask_spend'))`);
        await other.query(
          `INSERT INTO "ask_usage" ("user_id", "question", "month", "outcome", "cost_micro_usd")
           VALUES ($1, 'budget-improve', '2026-12', 'pending', 100)`,
          [OTHER],
        );
        const mine = store.reserve(PERSON, "budget-improve", HASH, WINDOW, limits);
        // Long enough for this reservation to reach the spend check and wait there.
        await new Promise((resolve) => {
          setTimeout(resolve, 300);
        });
        await other.commitTransaction();
        expect(await mine).toEqual({ kind: "spend_cap" });
      } finally {
        await other.release();
      }
    });

    it("stops counting a pending row after 5 minutes and settles it at the next question", async () => {
      await ds.query(
        `INSERT INTO "ask_usage" ("user_id", "question", "month", "outcome", "cost_micro_usd", "created_at")
         VALUES ($1, 'budget-improve', '2026-12', 'pending', 62972, $2),
                ($1, 'budget-keep-to', '2026-12', 'pending', 62972, $3)`,
        [PERSON, ago(5 * 60 + 5), ago(4 * 60 + 55)],
      );
      // Only the one under 5 minutes holds a place.
      expect(await store.monthUsed(PERSON, WINDOW)).toBe(1);
      // The stale one is not in flight either: the same question can be asked again.
      expect(await store.inFlight(PERSON, "budget-improve")).toBe(false);
      expect(await store.inFlight(PERSON, "budget-keep-to")).toBe(true);
      expect((await store.reserve(PERSON, "budget-improve", HASH, WINDOW, LIMITS)).kind).toBe(
        "reserved",
      );
      const rows = await ds.query(
        `SELECT question, outcome, reason, cost_micro_usd FROM ask_usage
         WHERE user_id = $1 ORDER BY created_at`,
        [PERSON],
      );
      expect(rows).toEqual([
        // Settled, keeping its hold as its cost: it may have been billed.
        {
          question: "budget-improve",
          outcome: "fallback",
          reason: "stale",
          cost_micro_usd: 62_972,
        },
        { question: "budget-keep-to", outcome: "pending", reason: null, cost_micro_usd: 62_972 },
        { question: "budget-improve", outcome: "pending", reason: null, cost_micro_usd: 100 },
      ]);
    });

    it("finds a saved answer or a question in flight before holding a place", async () => {
      await store.setOptedIn(PERSON, true);
      await store.saveAnswer(PERSON, "budget-improve", HASH, ANSWER);
      expect(await store.reserve(PERSON, "budget-improve", HASH, WINDOW, LIMITS)).toEqual({
        kind: "answered",
      });
      // Other figures: a place is held, and a second click on the question is in flight.
      const held = await store.reserve(PERSON, "budget-improve", OTHER_HASH, WINDOW, LIMITS);
      expect(held.kind).toBe("reserved");
      expect(await store.reserve(PERSON, "budget-improve", OTHER_HASH, WINDOW, LIMITS)).toEqual({
        kind: "in_flight",
      });
      // Another person's question is not.
      expect((await store.reserve(OTHER, "budget-improve", OTHER_HASH, WINDOW, LIMITS)).kind).toBe(
        "reserved",
      );
      expect(await store.monthUsed(PERSON, WINDOW)).toBe(1);
    });

    it("finishes and saves at once, keeping one saved answer per question", async () => {
      await store.setOptedIn(PERSON, true);
      await store.setOptedIn(OTHER, true);
      await store.saveAnswer(PERSON, "budget-improve", HASH, ANSWER);
      await store.saveAnswer(PERSON, "budget-keep-to", HASH, ANSWER);
      await store.saveAnswer(OTHER, "budget-improve", HASH, ANSWER);
      const held = await store.reserve(PERSON, "budget-improve", OTHER_HASH, WINDOW, LIMITS);
      if (held.kind !== "reserved") {
        throw new Error("expected a reservation");
      }
      const result = {
        outcome: "shown" as const,
        reason: null,
        inputTokens: 1,
        outputTokens: 1,
        cacheReadTokens: 0,
        costMicroUsd: 11,
      };
      await store.finish(held.id, result, {
        userId: PERSON,
        questionId: "budget-improve",
        hash: OTHER_HASH,
        answer: ANSWER,
      });
      // The old figures' answer to the same question is gone; other questions and people stay.
      expect(await store.findAnswer(PERSON, "budget-improve", HASH)).toBeNull();
      expect(await store.findAnswer(PERSON, "budget-improve", OTHER_HASH)).toEqual(ANSWER);
      expect(await store.findAnswer(PERSON, "budget-keep-to", HASH)).toEqual(ANSWER);
      expect(await store.findAnswer(OTHER, "budget-improve", HASH)).toEqual(ANSWER);
      expect(await store.inFlight(PERSON, "budget-improve")).toBe(false);
    });

    it("leaves the row pending and saves nothing when finishing fails part way", async () => {
      await store.setOptedIn(PERSON, true);
      const held = await store.reserve(PERSON, "budget-improve", HASH, WINDOW, LIMITS);
      if (held.kind !== "reserved") {
        throw new Error("expected a reservation");
      }
      // A token count past the integer column fails the update after the save: both roll back.
      const bad = {
        outcome: "shown" as const,
        reason: null,
        inputTokens: 2_147_483_648,
        outputTokens: 0,
        cacheReadTokens: 0,
        costMicroUsd: 0,
      };
      await expect(
        store.finish(held.id, bad, {
          userId: PERSON,
          questionId: "budget-improve",
          hash: HASH,
          answer: ANSWER,
        }),
      ).rejects.toThrow();
      expect(await store.findAnswer(PERSON, "budget-improve", HASH)).toBeNull();
      expect(await store.inFlight(PERSON, "budget-improve")).toBe(true);
    });

    it("lets only one of two questions at once take the last place", async () => {
      const limits = { ...LIMITS, monthly: 1 };
      const results = await Promise.all([
        store.reserve(PERSON, "budget-improve", HASH, WINDOW, limits),
        store.reserve(PERSON, "budget-keep-to", HASH, WINDOW, limits),
      ]);
      expect(results.map((r) => r.kind).sort()).toEqual(["monthly_limit", "reserved"]);
    });
  },
);
