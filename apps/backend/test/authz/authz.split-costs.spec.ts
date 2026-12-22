import "reflect-metadata";
import { randomUUID } from "node:crypto";
import {
  ErrorResponse,
  etagFor,
  JoinSplitGroupResponse,
  LeaveSplitGroupResponse,
  SharedSplitGroupResponse,
  SplitActivityResponse,
  SplitCostResponse,
  SplitGroupListResponse,
  SplitGroupResponse,
  SplitLinkResponse,
  SplitPersonResponse,
} from "@flump/api-contract";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, sansRequestId, truncateAll, USER_A } from "./support";
import type { AuthzHarness, HttpMethod } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * Split costs, real AppModule on real Postgres. A has a group with a cost and a payment in it, and
 * B is not in the group. Every route: no session gets 401, B gets exactly what a missing group
 * answers, and with the area off everything but leaving answers feature_disabled.
 */
const dbMode = resolveDbTestMode(process.env);

describe.skipIf(dbMode === "skip")("authz: split costs (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();

  const group = randomUUID();
  const ada = randomUUID();
  const ben = randomUUID();
  const dinner = randomUUID();
  const paid = randomUUID();
  const costBody = {
    what: "Dinner",
    amount: 30,
    paidBy: ada,
    date: "2026-12-20",
    method: "equal",
    people: [{ personId: ada }, { personId: ben }],
  };
  const groupBody = {
    id: group,
    name: "Lisbon",
    me: { id: ada, name: "Ada" },
    people: [{ id: ben, name: "Ben" }],
  };

  interface Case {
    key: string;
    method: HttpMethod;
    /** The path for a group id, so the same call can be made for one that does not exist. */
    path: (groupId: string) => string;
    body?: object;
  }
  const IN_GROUP: Array<Case> = [
    { key: "GET /split-groups/:id", method: "get", path: (g) => `/split-groups/${g}` },
    {
      key: "PATCH /split-groups/:id",
      method: "patch",
      path: (g) => `/split-groups/${g}`,
      body: { name: "Mine" },
    },
    {
      key: "GET /split-groups/:id/activity",
      method: "get",
      path: (g) => `/split-groups/${g}/activity`,
    },
    {
      key: "POST /split-groups/:id/people",
      method: "post",
      path: (g) => `/split-groups/${g}/people`,
      body: { id: randomUUID(), name: "Eve" },
    },
    {
      key: "PATCH /split-groups/:id/people/:personId",
      method: "patch",
      path: (g) => `/split-groups/${g}/people/${ben}`,
      body: { name: "Eve" },
    },
    {
      key: "DELETE /split-groups/:id/people/:personId",
      method: "delete",
      path: (g) => `/split-groups/${g}/people/${ben}`,
    },
    {
      key: "POST /split-groups/:id/costs",
      method: "post",
      path: (g) => `/split-groups/${g}/costs`,
      body: { id: randomUUID(), ...costBody },
    },
    {
      key: "PATCH /split-groups/:id/costs/:costId",
      method: "patch",
      path: (g) => `/split-groups/${g}/costs/${dinner}`,
      body: { ...costBody, amount: 1 },
    },
    {
      key: "DELETE /split-groups/:id/costs/:costId",
      method: "delete",
      path: (g) => `/split-groups/${g}/costs/${dinner}`,
    },
    {
      key: "POST /split-groups/:id/costs/:costId/restore",
      method: "post",
      path: (g) => `/split-groups/${g}/costs/${dinner}/restore`,
      body: {},
    },
    {
      key: "POST /split-groups/:id/payments",
      method: "post",
      path: (g) => `/split-groups/${g}/payments`,
      body: { id: randomUUID(), from: ben, to: ada, amount: 1, date: "2026-12-21" },
    },
    {
      key: "DELETE /split-groups/:id/payments/:paymentId",
      method: "delete",
      path: (g) => `/split-groups/${g}/payments/${paid}`,
    },
  ];
  const LINK: Array<Case> = [
    { key: "GET /split-groups/:id/link", method: "get", path: (g) => `/split-groups/${g}/link` },
    {
      key: "POST /split-groups/:id/link",
      method: "post",
      path: (g) => `/split-groups/${g}/link`,
      body: {},
    },
    {
      key: "DELETE /split-groups/:id/link",
      method: "delete",
      path: (g) => `/split-groups/${g}/link`,
    },
    {
      key: "DELETE /split-groups/:id/people/:personId/access",
      method: "delete",
      path: (g) => `/split-groups/${g}/people/${ben}/access`,
    },
  ];
  /** A token of the right shape that opens nothing. */
  const DEAD = "x".repeat(43);
  const JOIN: Case = {
    key: "POST /split-links/join",
    method: "post",
    path: () => "/split-links/join",
    body: { token: DEAD, personId: ben },
  };
  const LEAVE: Case = {
    key: "POST /split-groups/:id/leave",
    method: "post",
    path: (g) => `/split-groups/${g}/leave`,
    body: { deletesGroup: true },
  };
  const OWN: Array<Case> = [
    { key: "GET /split-groups", method: "get", path: () => "/split-groups" },
    { key: "POST /split-groups", method: "post", path: () => "/split-groups", body: groupBody },
  ];

  const setArea = async (state: "on" | "off" | "testers") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ('splitCosts', $1)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [state],
    );
    h.app.get(FeatureStatesService).forget();
  };
  const groupOfA = async () =>
    parseBody(SplitGroupResponse, (await h.call("get", `/split-groups/${group}`, h.tokens.a)).body);

  beforeAll(async () => {
    h = await bootAuthzHarness();
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "split-costs")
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
    await setArea("on");
    const made = await h.call("post", "/split-groups", h.tokens.a, groupBody);
    expect(made.status).toBe(201);
    const cost = { id: dinner, ...costBody };
    expect((await h.call("post", `/split-groups/${group}/costs`, h.tokens.a, cost)).status).toBe(
      201,
    );
    const payment = { id: paid, from: ben, to: ada, amount: 5, date: "2026-12-21" };
    expect(
      (await h.call("post", `/split-groups/${group}/payments`, h.tokens.a, payment)).status,
    ).toBe(201);
  });

  it.each([...OWN, ...IN_GROUP, ...LINK, JOIN, LEAVE].map((c) => [c.key, c] as const))(
    "%s: no, expired and dev-bypass tokens get 401, nothing changed",
    async (key, c) => {
      const before = await groupOfA();
      for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
        expect((await h.call(c.method, c.path(group), token, c.body)).status).toBe(401);
      }
      expect(await groupOfA()).toEqual(before);
      exercised.add(`${key}:authn`);
    },
  );

  it.each([...IN_GROUP, ...LINK, LEAVE].map((c) => [c.key, c] as const))(
    "%s: someone outside the group gets the answer of a group that does not exist",
    async (key, c) => {
      const before = await groupOfA();
      const real = await h.call(c.method, c.path(group), h.tokens.b, c.body);
      const missing = await h.call(c.method, c.path(randomUUID()), h.tokens.b, c.body);
      expect(real.status).toBe(404);
      expect(sansRequestId(real.body)).toEqual(sansRequestId(missing.body));
      expect(await groupOfA()).toEqual(before);
      exercised.add(`${key}:idor`);
    },
  );

  it("the list and a new group never show or take over somebody else's", async () => {
    const list = await h.call("get", "/split-groups", h.tokens.b);
    expect(parseBody(SplitGroupListResponse, list.body).groups).toEqual([]);
    exercised.add("GET /split-groups:idor");
    const taken = await h.call("post", "/split-groups", h.tokens.b, groupBody);
    expect(taken.status).toBe(409);
    expect(JSON.stringify(taken.body)).not.toContain("Lisbon");
    exercised.add("POST /split-groups:idor");
  });

  const turnOnLink = async () => {
    const res = await h.call("post", `/split-groups/${group}/link`, h.tokens.a, {});
    expect(res.status).toBe(200);
    return parseBody(SplitLinkResponse, res.body).link?.token ?? "";
  };
  const look = (token: string) => h.call("post", "/split-links/open", undefined, { token });

  it("the link shows the group to anyone, and nothing about accounts", async () => {
    const token = await turnOnLink();
    const seen = await look(token);
    expect(seen.status).toBe(200);
    expect(parseBody(SharedSplitGroupResponse, seen.body)).toEqual({
      name: "Lisbon",
      currency: "GBP",
      people: [
        { id: ada, name: "Ada", hasLeft: false },
        { id: ben, name: "Ben", hasLeft: false },
      ],
      costs: [
        {
          id: dinner,
          what: "Dinner",
          amount: 30,
          paidBy: ada,
          date: "2026-12-20",
          parts: expect.arrayContaining([
            { personId: ada, amount: 15 },
            { personId: ben, amount: 15 },
          ]),
          original: null,
        },
      ],
      payments: [{ id: paid, from: ben, to: ada, amount: 5, date: "2026-12-21" }],
    });
    expect(JSON.stringify(seen.body)).not.toContain(group);
    expect(JSON.stringify(seen.body)).not.toContain(USER_A);
    expect(seen.headers["cache-control"]).toContain("no-store");
  });

  it("the link's token opens no other route, and every dead link gets one answer", async () => {
    const token = await turnOnLink();
    for (const c of [...OWN, ...IN_GROUP, ...LINK, JOIN, LEAVE]) {
      expect((await h.call(c.method, c.path(group), token, c.body)).status, c.key).toBe(401);
    }
    const unknown = await look(DEAD);
    expect(unknown.status).toBe(404);
    expect((await look("short")).status).toBe(400);
    expect((await h.call("delete", `/split-groups/${group}/link`, h.tokens.a)).status).toBe(200);
    const off = await look(token);
    expect(off.status).toBe(404);
    expect(sansRequestId(off.body)).toEqual(sansRequestId(unknown.body));
  });

  it("the link works only while somebody in the group has the area", async () => {
    const token = await turnOnLink();
    await setArea("testers");
    // Nobody in the group could reach the page that turns it off.
    expect((await look(token)).status).toBe(404);
    vi.stubEnv("BETA_ADMIN_USER_IDS", USER_A);
    expect((await look(token)).status).toBe(200);
    await setArea("off");
    const closed = await look(token);
    vi.unstubAllEnvs();
    expect(sansRequestId(closed.body)).toEqual(sansRequestId((await look(DEAD)).body));
  });

  it("looking is limited to 60 a minute from one address", async () => {
    const token = await turnOnLink();
    const statuses = [];
    for (let i = 0; i < 61; i += 1) {
      statuses.push((await look(token)).status);
    }
    expect(statuses.filter((s) => s === 200)).toHaveLength(60);
    expect(statuses.at(-1)).toBe(429);
  });

  it("someone joins with the link, and only while it is on", async () => {
    const dead = await h.call(JOIN.method, JOIN.path(""), h.tokens.b, JOIN.body);
    expect(dead.status).toBe(404);
    expect((await h.call("get", `/split-groups/${group}`, h.tokens.b)).status).toBe(404);
    exercised.add(`${JOIN.key}:idor`);
    const body = { token: await turnOnLink(), personId: ben };
    const joined = await h.call(JOIN.method, JOIN.path(""), h.tokens.b, body);
    expect(joined.status).toBe(200);
    expect(parseBody(JoinSplitGroupResponse, joined.body)).toEqual({ groupId: group });
    expect((await h.call("get", `/split-groups/${group}`, h.tokens.b)).status).toBe(200);
  });

  it("a member's calls work end to end, and no answer holds a Flump user id", async () => {
    const answers: Array<unknown> = [];
    const call = async (
      method: HttpMethod,
      path: string,
      body?: object,
      headers?: Record<string, string>,
    ) => {
      const res = await h.call(method, path, h.tokens.a, body).set(headers ?? {});
      answers.push(res.body);
      return res;
    };
    const at = `/split-groups/${group}`;
    const eve = randomUUID();
    const added = await call("post", `${at}/people`, { id: eve, name: " Eve " });
    expect(added.status).toBe(201);
    const { person } = parseBody(SplitPersonResponse, added.body);
    expect(person.name).toBe("Eve");

    const edit = { ...costBody, amount: 40 };
    const first = (await groupOfA()).costs[0];
    const ifMatch = { "If-Match": etagFor(new Date(first?.updatedAt ?? "")) };
    const edited = await call("patch", `${at}/costs/${dinner}`, edit, ifMatch);
    expect(edited.status).toBe(200);
    expect(parseBody(SplitCostResponse, edited.body).cost.parts.map((p) => p.amount)).toEqual([
      20, 20,
    ]);
    // The older version again: refused, so nothing is overwritten unseen.
    const stale = await call("patch", `${at}/costs/${dinner}`, costBody, ifMatch);
    expect(stale.status).toBe(412);

    expect((await call("delete", `${at}/costs/${dinner}`)).status).toBe(200);
    expect((await call("post", `${at}/costs/${dinner}/restore`, {})).status).toBe(200);
    expect((await call("delete", `${at}/payments/${paid}`)).status).toBe(200);
    expect((await call("delete", `${at}/people/${eve}`)).status).toBe(200);
    const activity = await call("get", `${at}/activity`);
    expect(parseBody(SplitActivityResponse, activity.body).activity.map((a) => a.kind)).toEqual([
      "paymentDeleted",
      "costRestored",
      "costDeleted",
      "costChanged",
      "personAdded",
      "paymentAdded",
      "costAdded",
    ]);
    await call("get", at);
    await call("get", "/split-groups");
    expect(JSON.stringify(answers)).not.toContain(USER_A);
  });

  it("refuses an amount, a date or a body that does not fit the contract", async () => {
    const at = `/split-groups/${group}/costs`;
    for (const wrong of [
      { amount: 0 },
      { amount: 1.005 },
      { date: "2026-02-30" },
      { what: " " },
      { people: [] },
      { bankDetails: "12-34-56" },
    ]) {
      const body = { id: randomUUID(), ...costBody, ...wrong };
      const res = await h.call("post", at, h.tokens.a, body);
      expect(res.status, JSON.stringify(wrong)).toBe(400);
    }
    expect((await groupOfA()).costs).toHaveLength(1);
  });

  it("with the area off every route is closed but leaving, the way out", async () => {
    await setArea("off");
    for (const c of [...OWN, ...IN_GROUP, ...LINK, JOIN]) {
      const res = await h.call(c.method, c.path(group), h.tokens.a, c.body);
      expect(res.status, c.key).toBe(404);
      expect(parseBody(ErrorResponse, res.body).code, c.key).toBe("feature_disabled");
    }
    const left = await h.call("post", LEAVE.path(group), h.tokens.a, LEAVE.body);
    expect(left.status).toBe(200);
    expect(parseBody(LeaveSplitGroupResponse, left.body)).toEqual({ groupDeleted: true });
  });
});
