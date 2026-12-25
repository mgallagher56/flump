import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  BudgetEntryDto,
  ErrorResponse,
  etagFor,
  PlanListResponse,
  PlanResponse,
} from "@flump/api-contract";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, sansRequestId, truncateAll } from "./support";
import type { AuthzHarness, HttpMethod } from "./support";

vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

const dbMode = resolveDbTestMode(process.env);

describe.skipIf(dbMode === "skip")("authz: plans (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  let planId: string;
  const changeId = randomUUID();
  const planBody = {
    name: "A baby",
    changes: [
      {
        id: changeId,
        kind: "add",
        name: "Nursery",
        category: "childcare",
        isIncome: false,
        isEssential: true,
        amount: 950,
        frequency: "monthly",
        startMonth: "2027-06",
        endMonth: null,
      },
    ],
  };
  const line = { category: "childcare", name: "Nursery", amount: 950 };

  interface Case {
    key: string;
    method: HttpMethod;
    path: (id: string) => string;
    body?: object;
  }
  const OWN: Array<Case> = [
    { key: "GET /plans", method: "get", path: () => "/plans" },
    { key: "POST /plans", method: "post", path: () => "/plans", body: planBody },
  ];
  const BY_ID: Array<Case> = [
    {
      key: "PUT /plans/:id",
      method: "put",
      path: (id) => `/plans/${id}`,
      body: { ...planBody, name: "Changed" },
    },
    { key: "DELETE /plans/:id", method: "delete", path: (id) => `/plans/${id}` },
  ];
  const ALL = [...OWN, ...BY_ID].map((c) => [c.key, c] as const);
  const send = (c: Case, id: string, token: string | undefined) =>
    h.call(c.method, c.path(id), token, c.body);

  const setArea = async (key: "plans" | "budgetDates", state: "on" | "off") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ($1, $2)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [key, state],
    );
    h.app.get(FeatureStatesService).forget();
  };
  const plansOf = async (token: string) =>
    parseBody(PlanListResponse, (await h.call("get", "/plans", token)).body).plans;
  const linesOf = async (token: string) =>
    parseBody(BudgetEntryDto.array(), (await h.call("get", "/budget-entries", token)).body);

  beforeAll(async () => {
    h = await bootAuthzHarness();
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "plans")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    if (h) {
      await h.dataSource.query(`DELETE FROM "feature_states"`);
      h.app.get(FeatureStatesService).forget();
    }
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
    await setArea("budgetDates", "on");
    await setArea("plans", "on");
    const added = await h.call("post", "/plans", h.tokens.a, planBody);
    expect(added.status).toBe(201);
    planId = parseBody(PlanResponse, added.body).plan.id;
  });

  it.each(ALL)("%s: no, expired and dev-bypass tokens get 401, nothing changed", async (key, c) => {
    const before = await plansOf(h.tokens.a);
    for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
      expect((await send(c, planId, token)).status).toBe(401);
    }
    expect(await plansOf(h.tokens.a)).toEqual(before);
    exercised.add(`${key}:authn`);
  });

  it.each(BY_ID.map((c) => [c.key, c] as const))(
    "%s: somebody else's answers as one that does not exist",
    async (key, c) => {
      const before = await plansOf(h.tokens.a);
      const real = await send(c, planId, h.tokens.b);
      const missing = await send(c, randomUUID(), h.tokens.b);
      expect(real.status).toBe(404);
      expect(sansRequestId(real.body)).toEqual(sansRequestId(missing.body));
      expect(await plansOf(h.tokens.a)).toEqual(before);
      exercised.add(`${key}:idor`);
    },
  );

  it("each person has their own plans", async () => {
    const before = await plansOf(h.tokens.a);
    expect(await plansOf(h.tokens.b)).toEqual([]);
    exercised.add("GET /plans:idor");
    expect((await h.call("post", "/plans", h.tokens.b, planBody)).status).toBe(201);
    expect(await plansOf(h.tokens.a)).toEqual(before);
    expect(await plansOf(h.tokens.b)).toHaveLength(1);
    exercised.add("POST /plans:idor");
  });

  it.each(["plans", "budgetDates"] as const)(
    "with %s off, every route and a save from a plan answer feature_disabled",
    async (area) => {
      await setArea(area, "off");
      for (const [, c] of ALL) {
        const res = await send(c, planId, h.tokens.a);
        expect(res.status).toBe(404);
        expect(parseBody(ErrorResponse, res.body).code).toBe("feature_disabled");
      }
      const fromPlan = { planId, changeId };
      const used = await h.call("post", "/budget-entries", h.tokens.a, { ...line, fromPlan });
      expect(used.status).toBe(404);
      expect(parseBody(ErrorResponse, used.body).code).toBe("feature_disabled");
      expect((await h.call("post", "/budget-entries", h.tokens.a, line)).status).toBe(201);
      expect(await linesOf(h.tokens.a)).toHaveLength(1);
      await setArea(area, "on");
      expect(await plansOf(h.tokens.a)).toHaveLength(1);
    },
  );

  it("an edit carries a version, and a stale one is refused", async () => {
    const [plan] = await plansOf(h.tokens.a);
    const version = { "If-Match": etagFor(new Date(plan?.updatedAt ?? "")) };
    const rename = { ...planBody, name: "Two babies" };
    const edited = await h.call("put", `/plans/${planId}`, h.tokens.a, rename).set(version);
    const { updatedAt } = parseBody(PlanResponse, edited.body).plan;
    expect(edited.headers.etag).toBe(etagFor(new Date(updatedAt)));
    const again = await h.call("put", `/plans/${planId}`, h.tokens.a, planBody).set(version);
    expect(again.status).toBe(412);
    expect((await h.call("delete", `/plans/${planId}`, h.tokens.a)).body).toEqual({ id: planId });
    expect(await plansOf(h.tokens.a)).toEqual([]);
  });

  it("a retried add with the same key saves one plan", async () => {
    const key = { "Idempotency-Key": randomUUID() };
    const first = await h.call("post", "/plans", h.tokens.b, planBody).set(key);
    const retry = await h.call("post", "/plans", h.tokens.b, planBody).set(key);
    expect(retry.status).toBe(201);
    expect(retry.body).toEqual(first.body);
    expect(await plansOf(h.tokens.b)).toHaveLength(1);
  });

  it("the free limit answers plan_limit_reached with no limit kind", async () => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ('plus', 'on')
       ON CONFLICT ("key") DO UPDATE SET "state" = 'on'`,
    );
    h.app.get(FeatureStatesService).forget();
    const res = await h.call("post", "/plans", h.tokens.a, planBody);
    await h.dataSource.query(`DELETE FROM "feature_states" WHERE "key" = 'plus'`);
    h.app.get(FeatureStatesService).forget();
    expect(res.status).toBe(403);
    expect(sansRequestId(res.body)).toEqual({
      code: "plan_limit_reached",
      message: "Free plan limit reached: you can keep up to 1 saved plan.",
    });
  });

  it("a budget save uses a change once, and never somebody else's", async () => {
    const used = { ...line, startMonth: "2027-06", fromPlan: { planId, changeId } };
    expect((await h.call("post", "/budget-entries", h.tokens.b, used)).status).toBe(409);
    expect(await linesOf(h.tokens.b)).toEqual([]);
    expect((await h.call("post", "/budget-entries", h.tokens.a, used)).status).toBe(201);
    expect((await plansOf(h.tokens.a))[0]?.changes).toEqual([]);
    const retry = await h.call("post", "/budget-entries", h.tokens.a, used);
    expect(retry.status).toBe(409);
    expect(parseBody(ErrorResponse, retry.body).code).toBe("conflict");
    expect(await linesOf(h.tokens.a)).toHaveLength(1);
  });
});
