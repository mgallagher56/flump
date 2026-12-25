import "reflect-metadata";
import { SAVED_PLANS_MAX } from "@flump/api-contract";
import type { PlanChange, SavePlanRequest } from "@flump/api-contract";
import { FREE_PLAN_LIMITS } from "@flump/business-details";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { PlanService } from "../../billing/plan.service";
import { cliDataSourceOptions } from "../../data-source.options";
import { Account } from "../../entities/account.entity";
import { BudgetEntry } from "../../entities/budget-entry.entity";
import { SavedPlan } from "../../entities/saved-plan.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { AddPlans1798685000000, PLANS_DOWN_REFUSAL } from "../../migrations/AddPlans1798685000000";
import { decryptName } from "../../security/name-cipher";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { FakeFeatureStates } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { whileLocked } from "../../testing/whileLocked";
import { BudgetService } from "../budget/budget.service";
import { SavedPlansService } from "./saved-plans.service";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const SAM = ["user", "plans", "sam"].join("_");
const PRIYA = ["user", "plans", "priya"].join("_");
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MADE = new Date("2026-12-01T09:00:00.000Z");
const CIPHERTEXT = /^v1:[0-9a-f]{24}:[0-9a-f]{32}:[0-9a-f]+$/;

const NURSERY: PlanChange = {
  id: uuid(1),
  kind: "add",
  name: "Nursery",
  category: "childcare",
  isIncome: false,
  isEssential: true,
  amount: 950.5,
  frequency: "monthly",
  startMonth: "2027-06",
  endMonth: null,
};
const LESS_RENT: PlanChange = {
  id: uuid(2),
  kind: "amount",
  line: { entryId: uuid(51) },
  lineName: "Rent",
  to: { amount: 700, frequency: "monthly" },
  fromMonth: "2027-03",
  toMonth: null,
};
const NO_GYM: PlanChange = {
  id: uuid(3),
  kind: "stop",
  line: { link: "housing" },
  lineName: "Gym",
  fromMonth: "2027-02",
  toMonth: "2027-04",
};
const body = (over: Partial<SavePlanRequest> = {}): SavePlanRequest => ({
  name: "A baby",
  changes: [NURSERY, LESS_RENT],
  ...over,
});
const LINE = { category: "childcare", name: "Nursery", amount: 950.5 };

const NOT_FOUND = { status: 404, response: { code: "not_found", message: "Plan not found." } };
const GONE = {
  status: 409,
  response: { code: "conflict", message: "This change is no longer in the plan." },
};
const STALE = { status: 412, response: { code: "precondition_failed" } };
const OVER_FREE_LIMIT = { status: 403, response: { code: "plan_limit_reached" } };
const CLOSED = { status: 404, response: { code: "feature_disabled" } };

describe.skipIf(resolveDbTestMode(process.env) === "skip")("saved plans (real Postgres)", () => {
  let ds: DataSource;

  const plansFor = (features: FakeFeatureStates) =>
    new SavedPlansService(ds, new PlanService(ds, features));
  const budgetFor = (features: FakeFeatureStates) =>
    new BudgetService(
      ds.getRepository(BudgetEntry),
      ds.getRepository(UserProfile),
      ds.getRepository(Account),
      features,
    );
  const plusEnforced = () => plansFor(new FakeFeatureStates());
  const plusNotEnforced = () => plansFor(new FakeFeatureStates(new Set(["plus"])));
  const budget = () => budgetFor(new FakeFeatureStates());
  const givePlus = (userId: string) =>
    ds.query(
      `INSERT INTO "entitlement_grants" ("user_id", "source", "provider_ref", "plan", "status", "current_period_end")
       VALUES ($1, 'stripe', $1, 'annual', 'active', now() + interval '1 day')`,
      [userId],
    );
  const saveMany = (userId: string, count: number) =>
    ds.query(
      `INSERT INTO "plans" ("user_id", "name", "changes")
       SELECT $1, 'Plan ' || n, '[]' FROM generate_series(1, $2::int) n`,
      [userId, count],
    );
  const plansOf = async (userId: string) => (await plusEnforced().list(userId)).plans;
  const only = async (userId: string) => must((await plansOf(userId))[0], "a plan");
  const budgetState = async () => ({
    entries: await ds.query(
      `SELECT to_jsonb(b) AS row, b.xmin::text FROM budget_entries b ORDER BY id`,
    ),
    accounts: await ds.query(`SELECT to_jsonb(a) AS row, a.xmin::text FROM accounts a ORDER BY id`),
    profiles: await ds.query(
      `SELECT to_jsonb(p) AS row, p.xmin::text FROM user_profiles p ORDER BY id`,
    ),
  });
  const linesOf = (userId: string) =>
    ds.getRepository(BudgetEntry).find({ where: { userId }, order: { createdAt: "ASC" } });

  const saved = async () => {
    const { plan } = await plusEnforced().create(SAM, body());
    return { plan, fromPlan: { planId: plan.id, changeId: NURSERY.id } };
  };
  const run = (direction: "up" | "down") =>
    ds.transaction(async (em) => {
      await new AddPlans1798685000000()[direction](must(em.queryRunner, "a query runner"));
    });
  const plansTable = (): Promise<Array<{ present: boolean }>> =>
    ds.query(`SELECT to_regclass('"plans"') IS NOT NULL AS "present"`);

  beforeAll(async () => {
    assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
    vi.stubEnv("NAME_ENCRYPTION_MODE", "write");
    vi.stubEnv("NAME_ENCRYPTION_KEYS", "");
    vi.stubEnv("NAME_ENCRYPTION_KEY", "p".repeat(40));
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
  });

  beforeEach(async () => {
    await ds.query(
      `TRUNCATE "plans", "budget_entries", "accounts", "user_profiles", "entitlement_grants" CASCADE`,
    );
    await ds.getRepository(UserProfile).insert({ userId: SAM });
    await ds.getRepository(Account).insert({
      userId: SAM,
      name: "Saver",
      type: "Saving",
      balance: 1200,
    });
    await ds.getRepository(BudgetEntry).insert([
      { id: uuid(51), userId: SAM, category: "housing", name: "Rent", amount: 900 },
      { id: uuid(52), userId: PRIYA, category: "housing", name: "Rent", amount: 800 },
    ]);
  });

  afterAll(async () => {
    vi.unstubAllEnvs();
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  describe("saving", () => {
    it("never writes to the budget, an account or the profile", async () => {
      const before = await budgetState();
      const service = plusNotEnforced();
      const { plan } = await service.create(SAM, body());
      await service.create(SAM, body({ name: "Another" }));
      await service.update(SAM, plan.id, body({ changes: [NO_GYM] }), undefined);
      await service.list(SAM);
      await service.delete(SAM, plan.id);
      expect(await budgetState()).toEqual(before);
      expect(before.entries).toHaveLength(2);
      expect(before.accounts).toHaveLength(1);
      expect(before.profiles).toHaveLength(1);
    });

    it("answers what was typed, in the order it was typed", async () => {
      const changes = [NO_GYM, NURSERY, LESS_RENT];
      const { plan } = await plusEnforced().create(SAM, body({ changes }));
      expect(plan).toMatchObject({ name: "A baby", changes });
      expect(plan.updatedAt).toBe(plan.createdAt);
      expect(await plansOf(SAM)).toEqual([plan]);
    });

    it("lists the last edited first", async () => {
      const service = plusNotEnforced();
      const first = (await service.create(SAM, body({ name: "First" }))).plan;
      const second = (await service.create(SAM, body({ name: "Second" }))).plan;
      await ds.query(`UPDATE "plans" SET "updated_at" = $1`, [MADE]);
      await ds.query(`UPDATE "plans" SET "updated_at" = now() WHERE "id" = $1`, [second.id]);
      expect((await plansOf(SAM)).map(({ name }) => name)).toEqual(["Second", "First"]);
      await service.update(SAM, first.id, body({ name: "First" }), undefined);
      expect((await plansOf(SAM)).map(({ name }) => name)).toEqual(["First", "Second"]);
    });

    it("refuses an edit made from an old version, and gives each edit a new one", async () => {
      const service = plusEnforced();
      const { plan } = await service.create(SAM, body());
      const read = new Date(plan.updatedAt);
      const edited = (await service.update(SAM, plan.id, body({ name: "Two babies" }), read)).plan;
      expect(edited.name).toBe("Two babies");
      expect(edited.createdAt).toBe(plan.createdAt);
      expect(Date.parse(edited.updatedAt)).toBeGreaterThan(read.getTime());
      await expect(service.update(SAM, plan.id, body(), read)).rejects.toMatchObject(STALE);
      expect(await only(SAM)).toEqual(edited);
    });

    it("stores the name and the changes as ciphertext bound to the plan", async () => {
      const { plan } = await plusEnforced().create(SAM, body());
      const stored = async () => {
        const rows = await ds.query<Array<{ name: string; changes: string }>>(
          `SELECT "name", "changes" FROM "plans" WHERE "id" = $1`,
          [plan.id],
        );
        const row = must(rows[0], "the stored plan");
        expect(row.name).toMatch(CIPHERTEXT);
        expect(row.changes).toMatch(CIPHERTEXT);
        return [
          decryptName("plans", "name", plan.id, row.name),
          decryptName("plans", "changes", plan.id, row.changes),
        ];
      };
      expect(await stored()).toEqual(["A baby", JSON.stringify([NURSERY, LESS_RENT])]);
      await plusEnforced().update(SAM, plan.id, body({ changes: [NO_GYM] }), undefined);
      expect(await stored()).toEqual(["A baby", JSON.stringify([NO_GYM])]);
    });

    it.each(["not json", '{"id":1}', '[{"kind":"add"}]'])(
      "refuses to read back changes the contract does not know: %s",
      async (changes) => {
        await ds.getRepository(SavedPlan).insert({ userId: SAM, name: "Odd", changes });
        await expect(plansOf(SAM)).rejects.toThrow(
          /^Row shape mismatch in query "plans": changes$/,
        );
      },
    );
  });

  describe("somebody else's plan", () => {
    it("is not listed, and cannot be changed or deleted", async () => {
      const { plan } = await plusEnforced().create(SAM, body());
      expect(await plansOf(PRIYA)).toEqual([]);
      const service = plusEnforced();
      for (const id of [plan.id, uuid(999)]) {
        await expect(service.update(PRIYA, id, body(), undefined)).rejects.toMatchObject(NOT_FOUND);
        await expect(service.delete(PRIYA, id)).rejects.toMatchObject(NOT_FOUND);
      }
      expect(await plansOf(SAM)).toEqual([plan]);
    });

    it("cannot be named in a budget save", async () => {
      const { plan } = await plusEnforced().create(SAM, body());
      const before = await budgetState();
      const fromPlan = { planId: plan.id, changeId: NURSERY.id };
      await expect(budget().createEntry(PRIYA, { ...LINE, fromPlan })).rejects.toMatchObject(GONE);
      await expect(
        budget().updateEntry(PRIYA, uuid(52), { amount: 1, fromPlan }, undefined),
      ).rejects.toMatchObject(GONE);
      expect(await budgetState()).toEqual(before);
      expect(await plansOf(SAM)).toEqual([plan]);
    });
  });

  describe("how many can be kept", () => {
    it("is one on the free plan: adding is refused at one, editing only above it", async () => {
      expect(FREE_PLAN_LIMITS.savedPlans).toBe(1);
      const service = plusEnforced();
      const { plan } = await service.create(SAM, body());
      await expect(service.create(SAM, body())).rejects.toMatchObject(OVER_FREE_LIMIT);
      await service.update(SAM, plan.id, body({ name: "Edited" }), undefined);

      await saveMany(SAM, 1);
      await expect(service.update(SAM, plan.id, body(), undefined)).rejects.toMatchObject(
        OVER_FREE_LIMIT,
      );
      expect((await plansOf(SAM)).map(({ name }) => name).sort()).toEqual(["Edited", "Plan 1"]);
      await service.delete(SAM, plan.id);
      expect((await service.update(SAM, (await only(SAM)).id, body(), undefined)).plan.name).toBe(
        "A baby",
      );
    });

    it("still lets a change be used in the budget above the free limit", async () => {
      const { plan } = await plusEnforced().create(SAM, body());
      await saveMany(SAM, 2);
      const fromPlan = { planId: plan.id, changeId: NURSERY.id };
      await budget().createEntry(SAM, { ...LINE, fromPlan });
      expect(await linesOf(SAM)).toHaveLength(2);
    });

    it("has no free limit with Flump Plus, or while Plus is not enforced", async () => {
      await givePlus(SAM);
      for (const [service, userId] of [
        [plusEnforced(), SAM],
        [plusNotEnforced(), PRIYA],
      ] as const) {
        await service.create(userId, body());
        const { plan } = await service.create(userId, body());
        await service.update(userId, plan.id, body(), undefined);
        expect(await plansOf(userId)).toHaveLength(2);
      }
    });

    it("is 100 for everyone, counting only the person's own", async () => {
      const service = plusNotEnforced();
      await saveMany(SAM, SAVED_PLANS_MAX - 1);
      await saveMany(PRIYA, 5);
      const { plan } = await service.create(SAM, body());
      await expect(service.create(SAM, body())).rejects.toMatchObject({
        status: 409,
        response: { code: "conflict", message: "You can have up to 100 saved plans." },
      });
      await service.update(SAM, plan.id, body({ name: "Edited" }), undefined);
      expect(await plansOf(SAM)).toHaveLength(100);
    });

    it("holds when several are saved at once", async () => {
      const free = await Promise.allSettled(
        [1, 2, 3, 4].map(() => plusEnforced().create(SAM, body())),
      );
      expect(free.map(({ status }) => status).sort()).toEqual([
        "fulfilled",
        "rejected",
        "rejected",
        "rejected",
      ]);
      expect(await plansOf(SAM)).toHaveLength(1);

      await saveMany(PRIYA, SAVED_PLANS_MAX - 1);
      const full = await Promise.allSettled(
        [1, 2, 3].map(() => plusNotEnforced().create(PRIYA, body())),
      );
      expect(full.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      expect(await plansOf(PRIYA)).toHaveLength(100);
    });
  });

  describe("using a change in the budget", () => {
    it("saves the line once and takes only that change out of the plan", async () => {
      const { plan, fromPlan } = await saved();
      const line = await budget().createEntry(SAM, { ...LINE, startMonth: "2027-06", fromPlan });
      expect(line).toMatchObject({ name: "Nursery", amount: 950.5, startMonth: "2027-06" });
      const left = await only(SAM);
      expect(left).toMatchObject({ id: plan.id, name: "A baby", changes: [LESS_RENT] });
      expect(Date.parse(left.updatedAt)).toBeGreaterThan(Date.parse(plan.updatedAt));

      await expect(budget().createEntry(SAM, { ...LINE, fromPlan })).rejects.toMatchObject(GONE);
      expect((await linesOf(SAM)).map(({ name }) => name)).toEqual(["Rent", "Nursery"]);
      expect(await only(SAM)).toEqual(left);
    });

    it("changes a saved line, and keeps the plan once its last change is used", async () => {
      const { plan } = await plusEnforced().create(SAM, body({ changes: [LESS_RENT] }));
      const fromPlan = { planId: plan.id, changeId: LESS_RENT.id };
      const before = must((await linesOf(SAM))[0], "the rent line");
      const edit = { amount: 700, fromPlan };
      await budget().updateEntry(SAM, uuid(51), edit, before.updatedAt);
      expect(await linesOf(SAM)).toMatchObject([{ name: "Rent", amount: 700 }]);
      expect((await only(SAM)).changes).toEqual([]);
      await expect(
        budget().updateEntry(SAM, uuid(51), { amount: 600, fromPlan }, undefined),
      ).rejects.toMatchObject(GONE);
      expect(await linesOf(SAM)).toMatchObject([{ amount: 700 }]);
    });

    it("leaves the change in the plan when the budget save is refused", async () => {
      const { plan, fromPlan } = await saved();
      const before = await budgetState();
      const old = new Date("2026-01-01T00:00:00.000Z");
      const refused: Array<[() => Promise<BudgetEntry>, number]> = [
        [() => budget().createEntry(SAM, { ...LINE, name: "x".repeat(65), fromPlan }), 400],
        [() => budget().updateEntry(SAM, uuid(51), { amount: 1, fromPlan }, old), 412],
        [() => budget().updateEntry(SAM, uuid(52), { amount: 1, fromPlan }, undefined), 404],
      ];
      for (const [save, status] of refused) {
        await expect(save()).rejects.toMatchObject({ status });
      }
      expect(await plansOf(SAM)).toEqual([plan]);
      expect(await budgetState()).toEqual(before);
    });

    it("adds one line when the same change is used twice at once", async () => {
      const { fromPlan } = await saved();
      const tries = await Promise.allSettled(
        [1, 2, 3].map(() => budget().createEntry(SAM, { ...LINE, fromPlan })),
      );
      expect(tries.filter(({ status }) => status === "fulfilled")).toHaveLength(1);
      expect(await linesOf(SAM)).toHaveLength(2);
    });

    it("waits for an edit of the plan in progress, then sees what it left", async () => {
      const { plan, fromPlan } = await saved();
      const { waited, error } = await whileLocked(
        ds,
        [[`UPDATE "plans" SET "changes" = '[]' WHERE "id" = $1`, [plan.id]]],
        () => budget().createEntry(SAM, { ...LINE, fromPlan }),
      );
      expect(waited).toBe(true);
      expect(error).toMatchObject(GONE);
      expect(await linesOf(SAM)).toHaveLength(1);
    });

    it("refuses a change that was never in the plan, or a plan that is gone", async () => {
      const { plan, fromPlan } = await saved();
      const wrong = { ...fromPlan, changeId: uuid(77) };
      await expect(budget().createEntry(SAM, { ...LINE, fromPlan: wrong })).rejects.toMatchObject(
        GONE,
      );
      await plusEnforced().delete(SAM, plan.id);
      await expect(budget().createEntry(SAM, { ...LINE, fromPlan })).rejects.toMatchObject(GONE);
      expect(await linesOf(SAM)).toHaveLength(1);
    });

    it("is refused as a closed area while plans are off, and other saves are not", async () => {
      const { plan, fromPlan } = await saved();
      const closed = budgetFor(new FakeFeatureStates(new Set(["plans"])));
      await expect(closed.createEntry(SAM, { ...LINE, fromPlan })).rejects.toMatchObject(CLOSED);
      await expect(
        closed.updateEntry(SAM, uuid(51), { amount: 1, fromPlan }, undefined),
      ).rejects.toMatchObject(CLOSED);
      expect(await plansOf(SAM)).toEqual([plan]);
      await closed.createEntry(SAM, LINE);
      await closed.updateEntry(SAM, uuid(51), { amount: 901 }, undefined);
      expect((await linesOf(SAM)).map(({ amount }) => amount)).toEqual([901, 950.5]);
      expect(await plansOf(SAM)).toEqual([plan]);
    });
  });

  it("the migration refuses to go down while a plan is saved, then goes down and up", async () => {
    const { plan } = await plusEnforced().create(SAM, body());
    await expect(run("down")).rejects.toThrow(PLANS_DOWN_REFUSAL);
    expect(await plansOf(SAM)).toEqual([plan]);
    await plusEnforced().delete(SAM, plan.id);
    await run("down");
    expect(await plansTable()).toEqual([{ present: false }]);
    await run("down");
    await run("up");
    expect(await plansTable()).toEqual([{ present: true }]);
    expect(await plansOf(SAM)).toEqual([]);
  });
});
