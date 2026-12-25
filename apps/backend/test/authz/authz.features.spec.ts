import "reflect-metadata";
import {
  AdminFeatureDto,
  AdminFeatureListResponse,
  FEATURE_KEYS,
  FeatureListResponse,
  FeatureReviewDto,
  PublicFeatureListResponse,
  routes,
} from "@flump/api-contract";
import type { RouteDefinition } from "@flump/api-contract";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { Account } from "../../src/entities/account.entity";
import { TaxRecord } from "../../src/entities/tax-record.entity";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import {
  bootAuthzHarness,
  MISSING_ID,
  sansRequestId,
  truncateAll,
  USER_A,
  USER_B,
} from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * Rollout flags, real AppModule on real Postgres. USER_A is the only admin (BETA_ADMIN_USER_IDS),
 * so A is a tester and B is not. GET /features answers each caller's own list; a route tagged with
 * a flag answers 404 feature_disabled while its area is off for the caller, and shared reads stay
 * open.
 */
const dbMode = resolveDbTestMode(process.env);

/** Moves B by the database, so the test needs no country opened (OPEN_COUNTRIES). */
async function moveB(h: AuthzHarness, country: string, currency: string): Promise<void> {
  // The profile row exists once B has saved anything.
  const saved = await h.call("patch", "/user-profile", h.tokens.b, { firstName: "Casey" });
  expect(saved.status).toBe(200);
  await h.dataSource.query(
    `UPDATE "user_profiles" SET "country" = $1, "currency" = $2 WHERE "user_id" = $3`,
    [country, currency, USER_B],
  );
  h.app.get(FeatureStatesService).forget();
}

/** Closed with nothing set: household by its older switch, and the areas that start off. */
const CLOSED_HERE: ReadonlyArray<string> = [
  "aiSetUp",
  "allowances",
  "appColours",
  "ask",
  "breathingRoomTarget",
  "budgetDates",
  "business",
  "clearView",
  "dateReminders",
  "driveReceipts",
  "exampleView",
  "goalsInOrder",
  "helpCentre",
  "helpSignposts",
  "homeCharts",
  "homeWidget",
  "household",
  "mailingList",
  "moneyInOut",
  "nextYearPlan",
  "overpayBesidePension",
  "parentalLeave",
  "plans",
  "plus",
  "plusForTwo",
  "receiptReading",
  "retirementFinalSalary",
  "retirementLifetimeIsa",
  "retirementLowerPay",
  "retirementMonthly",
  "retirementSpendingByAge",
  "splitCosts",
  "taxPot",
  "viewAccess",
  "yearPlan",
  "yearlyBills",
  "yourYear",
];

describe.skipIf(dbMode === "skip")("authz: rollout flags (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  const ran = (key: string) => exercised.add(key);

  const setState = async (key: string, state: string) => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ($1, $2)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state", "updated_at" = now()`,
      [key, state],
    );
    h.app.get(FeatureStatesService).forget();
  };
  const clearStates = async () => {
    await h.dataSource.query(`DELETE FROM "feature_states"`);
    h.app.get(FeatureStatesService).forget();
  };
  const featuresOf = async (token: string) => {
    const res = await h.call("get", "/features", token);
    expect(res.status).toBe(200);
    return parseBody(FeatureListResponse, res.body).features;
  };
  const line = { category: "housing", name: "Rent", amount: 900 };

  beforeAll(async () => {
    h = await bootAuthzHarness({ env: { BETA_ADMIN_USER_IDS: USER_A } });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "features")
      .map(([key]) => key)
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    if (h) {
      await clearStates();
    }
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
    await clearStates();
  });

  // States outlive truncateAll (it empties entity tables), so no other spec sees an area off.
  afterEach(clearStates);

  it("GET /features: 401 without a valid token", async () => {
    for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
      expect((await h.call("get", "/features", token)).status).toBe(401);
    }
    ran("GET /features");
  });

  it("GET /features: with nothing set every area is on for everyone, up to its older switch", async () => {
    // HOUSEHOLD_ENABLED is unset here, so household stays off under its ceiling (env-ceilings.ts).
    const open = FEATURE_KEYS.filter((key) => !CLOSED_HERE.includes(key));
    expect(await featuresOf(h.tokens.a)).toEqual(open);
    expect(await featuresOf(h.tokens.b)).toEqual(open);
    ran("GET /features");
  });

  it("GET /features: each caller gets their own list (testers areas for the admin only)", async () => {
    await setState("savings", "testers");
    await setState("debt", "off");
    const a = await featuresOf(h.tokens.a);
    const b = await featuresOf(h.tokens.b);
    expect(a).toContain("savings");
    expect(b).not.toContain("savings");
    expect(a).not.toContain("debt");
    expect(b).not.toContain("debt");
    ran("GET /features");
  });

  it("a flagged write answers 404 feature_disabled while its area is off, and writes nothing", async () => {
    await setState("budget", "off");
    for (const token of [h.tokens.a, h.tokens.b]) {
      const res = await h.call("post", "/budget-entries", token, line);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("feature_disabled");
    }
    const rows = await h.dataSource.query(`SELECT count(*)::int AS n FROM "budget_entries"`);
    expect(rows[0].n).toBe(0);
    // A shared read stays open: other pages build the picture from it.
    expect((await h.call("get", "/budget-entries", h.tokens.b)).status).toBe(200);
  });

  it("the home form saves a home while the Mortgage area is off, and refuses any mortgage", async () => {
    const pair = (body: object) => h.call("post", "/accounts/home-pair", h.tokens.b, body);
    const property = { fields: { name: "Home", balance: 300_000 } };
    const mortgage = { fields: { name: "Loan", balance: 200_000 } };
    const saved = await pair({ property, mortgage });
    expect(saved.status).toBe(200);
    const home = String(saved.body.property.id);
    const loan = String(saved.body.mortgage.id);
    const count = () => h.dataSource.getRepository(Account).countBy({ userId: USER_B });

    await setState("mortgage", "off");
    const refused = [
      { mortgage },
      { property, mortgage },
      { mortgage: { accountId: loan, fields: { balance: 1 } } },
      {
        property: { accountId: home, fields: {} },
        otherMortgages: [{ accountId: loan, fields: { accountSubtype: "btl_mortgage" } }],
      },
    ];
    for (const body of refused) {
      const res = await pair(body);
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("feature_disabled");
    }
    expect(await count()).toBe(2);
    expect((await pair({ property })).status).toBe(200);
    expect((await pair({ property: { accountId: home, fields: { balance: 1 } } })).status).toBe(
      200,
    );
    expect(await count()).toBe(3);

    // The one-account routes add no mortgage either.
    const single = await h.call("post", "/accounts", h.tokens.b, {
      name: "Loan",
      type: "Mortgage",
      balance: 1,
    });
    const turned = await h.call("patch", `/accounts/${home}`, h.tokens.b, { type: "Mortgage" });
    for (const res of [single, turned]) {
      expect(res.status).toBe(404);
      expect(res.body.code).toBe("feature_disabled");
    }
    expect(await count()).toBe(3);

    // Deleting stays open, as for any account.
    const body = { propertyId: home, mortgageIds: [loan] };
    expect((await h.call("post", "/accounts/home-pair/delete", h.tokens.b, body)).status).toBe(200);
    expect(await count()).toBe(1);
  });

  it("an area set to testers lets the admin through and refuses everyone else", async () => {
    await setState("budget", "testers");
    expect((await h.call("post", "/budget-entries", h.tokens.a, line)).status).toBe(201);
    const b = await h.call("post", "/budget-entries", h.tokens.b, line);
    expect(b.status).toBe(404);
    expect(b.body.code).toBe("feature_disabled");
  });

  it("the folded switches: bank connect and AI tokens follow their flags too", async () => {
    // In tests both older switches are open (not production), so the flag alone decides here.
    expect((await h.call("get", "/bank-connections/capability", h.tokens.b)).body).toEqual({
      enabled: true,
    });
    await setState("bankSync", "off");
    await setState("connectAi", "off");
    const connect = await h.call("post", "/bank-connections", h.tokens.b, {
      institutionId: "monzo",
    });
    expect(connect.status).toBe(404);
    expect(connect.body.code).toBe("feature_disabled");
    expect((await h.call("get", "/bank-connections/capability", h.tokens.b)).body).toEqual({
      enabled: false,
    });
    const token = await h.call("post", "/mcp-tokens", h.tokens.b, { name: "Laptop" });
    expect(token.status).toBe(404);
    expect(token.body.code).toBe("feature_disabled");
    expect((await h.call("get", "/mcp-tokens/context-pack", h.tokens.b)).status).toBe(404);
    // Listing tokens is never gated, so a user can always see and revoke what they made.
    expect((await h.call("get", "/mcp-tokens", h.tokens.b)).status).toBe(200);
    const rows = await h.dataSource.query(`SELECT count(*)::int AS n FROM "mcp_tokens"`);
    expect(rows[0].n).toBe(0);
  });

  /**
   * The country's side of the gate (plan "Opening Flump beyond the UK", step 10): B lives in
   * Ireland, and every area's own flag is on, so only the country can refuse.
   */
  describe("a person outside the UK", () => {
    const METHOD = {
      GET: "get",
      PUT: "put",
      POST: "post",
      PATCH: "patch",
      DELETE: "delete",
    } as const;
    // Written out by hand from the plan's table, not read from UK_ONLY_FEATURES. `ask` has routes of
    // its own but is off here for everyone, so its refusal would prove nothing.
    const UK_ONLY = [
      "calculators",
      "mortgageEstimates",
      "pension",
      "retirement",
      "selfAssessment",
      "bankSync",
    ];
    const UK_ONLY_ROUTES = [
      "DELETE tax-records/:id",
      "GET tax-records/:id",
      "GET tax-records/:id/receipt",
      "PATCH tax-records/:id",
      "POST bank-connections",
      "POST bank-connections/:id/refresh",
      "POST tax-records",
      "POST tax-records/bulk",
      "POST tax-records/bulk-delete",
      "PUT retirement-plan",
      "PUT tax-records/:id/receipt",
    ];

    it("GET /features leaves out the UK-only areas and keeps every other one", async () => {
      const uk = await featuresOf(h.tokens.b);
      await moveB(h, "IE", "EUR");
      expect(uk).toEqual(expect.arrayContaining(UK_ONLY));
      expect(await featuresOf(h.tokens.b)).toEqual(uk.filter((key) => !UK_ONLY.includes(key)));
      ran("GET /features");
    });

    it("refuses every route of a UK-only area, and still answers in the open ones", async () => {
      const tagged = Object.values(routes)
        .flatMap((group) => Object.values<RouteDefinition>(group))
        .filter((route) => route.feature !== undefined && UK_ONLY.includes(route.feature));
      // A new route in one of these areas is added to the list above, and so is checked here.
      expect(tagged.map((r) => `${r.method} ${r.path}`).sort()).toEqual(UK_ONLY_ROUTES);

      await moveB(h, "IE", "EUR");
      for (const route of tagged) {
        const path = `/${route.path.replace(":id", MISSING_ID)}`;
        const body = route.method === "GET" ? undefined : {};
        const res = await h.call(METHOD[route.method], path, h.tokens.b, body);
        expect([res.status, res.body.code], route.id).toEqual([404, "feature_disabled"]);
      }
      expect((await h.call("post", "/budget-entries", h.tokens.b, line)).status).toBe(201);
    });
  });

  /** An issued invoice of B's, as its path. */
  const issuedInvoiceOfB = async (): Promise<string> => {
    const work = await h.call("post", "/work-logs", h.tokens.b, {
      date: "2026-11-10",
      description: "Consulting",
      hoursWorked: 5,
      hourlyRate: 80,
    });
    expect(work.status).toBe(201);
    const made = await h.call("post", "/invoices", h.tokens.b, {
      workLogEntryIds: [work.body.entry.id],
      clientName: "A client",
      issueDate: "2026-11-15",
    });
    expect(made.status).toBe(201);
    const invoice = `/invoices/${made.body.invoice.id}`;
    expect((await h.call("post", `${invoice}/issue`, h.tokens.b)).status).toBe(200);
    return invoice;
  };

  // The invoice routes are tagged workLog, so the route gate alone lets these two through.
  it.each([
    {
      why: "the person lives outside the UK",
      close: () => moveB(h, "IE", "EUR"),
      open: () => moveB(h, "GB", "GBP"),
    },
    { why: "its flag is off", close: () => setState("selfAssessment", "off"), open: clearStates },
    {
      why: "it is open to testers only",
      close: () => setState("selfAssessment", "testers"),
      open: clearStates,
    },
  ])(
    "never adds a paid invoice to Self Assessment, by either route, while $why",
    async ({ close, open }) => {
      await close();
      const invoice = await issuedInvoiceOfB();
      const paid = { paidDate: "2026-11-20" };
      const both = await h.call("post", `${invoice}/mark-paid`, h.tokens.b, {
        ...paid,
        addToSelfAssessment: true,
      });
      expect([both.status, both.body.code]).toEqual([404, "feature_disabled"]);
      const alone = await h.call("post", `${invoice}/mark-paid`, h.tokens.b, paid);
      expect([alone.status, alone.body.invoice.status]).toEqual([200, "paid"]);
      const sync = await h.call("post", `${invoice}/sync-to-tax`, h.tokens.b);
      expect([sync.status, sync.body.code]).toEqual([404, "feature_disabled"]);
      expect(await h.dataSource.getRepository(TaxRecord).count()).toBe(0);

      // The same call adds it once the area is open, so it was the closed area that refused.
      await open();
      expect((await h.call("post", `${invoice}/sync-to-tax`, h.tokens.b)).status).toBe(200);
      expect(await h.dataSource.getRepository(TaxRecord).count()).toBe(1);
    },
  );

  const review = {
    step: "copy",
    checkedBy: "Sam",
    checkedOn: "2026-12-01",
    link: "https://github.com/acme/flump/pull/12",
  };
  const MISSING_REVIEW = "00000000-0000-4000-8000-000000000000";

  it("the admin routes answer anyone but the admin with the 404 of an unknown route, changing nothing", async () => {
    const cases: Array<{
      key: string;
      method: "get" | "put" | "post" | "delete";
      path: string;
      body?: object;
    }> = [
      { key: "GET /features/admin", method: "get", path: "/features/admin" },
      {
        key: "PUT /features/admin/:key/state",
        method: "put",
        path: "/features/admin/budget/state",
        body: { state: "off" },
      },
      {
        key: "POST /features/admin/:key/reviews",
        method: "post",
        path: "/features/admin/budget/reviews",
        body: review,
      },
      {
        key: "DELETE /features/admin/:key/reviews/:id",
        method: "delete",
        path: `/features/admin/budget/reviews/${MISSING_REVIEW}`,
      },
    ];
    for (const c of cases) {
      expect((await h.call(c.method, c.path, undefined, c.body)).status, c.key).toBe(401);
      const res = await h.call(c.method, c.path, h.tokens.b, c.body);
      expect(res.status, c.key).toBe(404);
      const unknown = await h.call(
        c.method,
        c.path.replace("/features/admin", "/features/nothing"),
        h.tokens.b,
        c.body,
      );
      expect(sansRequestId(res.body), c.key).toEqual(sansRequestId(unknown.body));
      ran(c.key);
    }
    const states = await h.dataSource.query(`SELECT count(*)::int AS n FROM "feature_states"`);
    const reviews = await h.dataSource.query(`SELECT count(*)::int AS n FROM "feature_reviews"`);
    expect([states[0].n, reviews[0].n]).toEqual([0, 0]);
  });

  it("the admin sets a state: saved, applied at once, and shown in the admin list", async () => {
    const before = await h.call("get", "/features/admin", h.tokens.a);
    expect(before.status).toBe(200);
    const listed = parseBody(AdminFeatureListResponse, before.body).features;
    expect(listed.map((f) => f.key)).toEqual([...FEATURE_KEYS]);
    expect(listed.find((f) => f.key === "budget")).toMatchObject({
      state: "on",
      defaultState: "on",
      saved: false,
      updatedAt: null,
    });

    const set = await h.call("put", "/features/admin/budget/state", h.tokens.a, { state: "off" });
    expect(set.status).toBe(200);
    const feature = parseBody(AdminFeatureDto, set.body);
    expect(feature).toMatchObject({ key: "budget", state: "off", saved: true });
    expect(set.headers.etag).toBe(`"${feature.updatedAt}"`);
    // No forget() here: the endpoint dropped the cached read itself, so B sees it at once.
    expect(await featuresOf(h.tokens.b)).not.toContain("budget");

    // A stale If-Match is refused and changes nothing.
    const stale = await h
      .call("put", "/features/admin/budget/state", h.tokens.a, { state: "on" })
      .set("If-Match", '"2020-01-01T00:00:00.000Z"');
    expect(stale.status).toBe(412);
    const current = await h
      .call("put", "/features/admin/budget/state", h.tokens.a, { state: "testers" })
      .set("If-Match", String(set.headers.etag));
    expect(current.status).toBe(200);
    expect(parseBody(AdminFeatureDto, current.body).state).toBe("testers");
    ran("GET /features/admin");
    ran("PUT /features/admin/:key/state");
  });

  it("the admin may move an area up with no review records: the gate is advisory", async () => {
    const off = await h.call("put", "/features/admin/debt/state", h.tokens.a, { state: "off" });
    expect(off.status).toBe(200);
    expect(await featuresOf(h.tokens.b)).not.toContain("debt");
    const res = await h
      .call("put", "/features/admin/debt/state", h.tokens.a, { state: "on" })
      .set("If-Match", String(off.headers.etag));
    expect(res.status).toBe(200);
    expect(await featuresOf(h.tokens.b)).toContain("debt");
    ran("PUT /features/admin/:key/state");
  });

  it("a save with no If-Match on an area already saved is refused (two first saves never overwrite)", async () => {
    await setState("debt", "off");
    const res = await h.call("put", "/features/admin/debt/state", h.tokens.a, { state: "on" });
    expect(res.status).toBe(412);
    expect(await featuresOf(h.tokens.b)).not.toContain("debt");
    ran("PUT /features/admin/:key/state");
  });

  it("an unknown area is 404 on every admin route, and a bad state is 400", async () => {
    expect(
      (await h.call("put", "/features/admin/nope/state", h.tokens.a, { state: "on" })).status,
    ).toBe(404);
    expect((await h.call("post", "/features/admin/nope/reviews", h.tokens.a, review)).status).toBe(
      404,
    );
    expect(
      (await h.call("delete", `/features/admin/nope/reviews/${MISSING_REVIEW}`, h.tokens.a)).status,
    ).toBe(404);
    expect(
      (await h.call("put", "/features/admin/budget/state", h.tokens.a, { state: "all" })).status,
    ).toBe(400);
    ran("PUT /features/admin/:key/state");
    ran("POST /features/admin/:key/reviews");
    ran("DELETE /features/admin/:key/reviews/:id");
  });

  it("the admin records and deletes review steps; bad ones are refused", async () => {
    const added = await h.call("post", "/features/admin/budget/reviews", h.tokens.a, {
      ...review,
      checkedBy: "  Sam  ",
    });
    expect(added.status).toBe(201);
    const saved = parseBody(FeatureReviewDto, added.body);
    expect(saved).toMatchObject({
      step: "copy",
      checkedBy: "Sam",
      checkedOn: "2026-12-01",
      note: null,
    });

    for (const bad of [
      { ...review, link: "http://example.com" },
      { ...review, checkedOn: "2999-01-01" },
      { ...review, step: "vibes" },
      { ...review, checkedBy: "" },
    ]) {
      expect((await h.call("post", "/features/admin/budget/reviews", h.tokens.a, bad)).status).toBe(
        400,
      );
    }

    const list = parseBody(
      AdminFeatureListResponse,
      (await h.call("get", "/features/admin", h.tokens.a)).body,
    );
    expect(list.features.find((f) => f.key === "budget")?.reviews.map((r) => r.id)).toEqual([
      saved.id,
    ]);

    // Another area's path cannot delete it.
    expect(
      (await h.call("delete", `/features/admin/debt/reviews/${saved.id}`, h.tokens.a)).status,
    ).toBe(404);
    const gone = await h.call("delete", `/features/admin/budget/reviews/${saved.id}`, h.tokens.a);
    expect(gone.status).toBe(200);
    expect(gone.body).toEqual({ success: true });
    expect(
      (await h.call("delete", `/features/admin/budget/reviews/${saved.id}`, h.tokens.a)).status,
    ).toBe(404);
    ran("POST /features/admin/:key/reviews");
    ran("DELETE /features/admin/:key/reviews/:id");
    ran("GET /features/admin");
  });

  it("GET /features/public: no sign-in, areas on for everyone only, cacheable", async () => {
    await setState("savings", "testers");
    await setState("debt", "off");
    const res = await h.call("get", "/features/public");
    expect(res.status).toBe(200);
    expect(res.headers["cache-control"]).toBe("public, max-age=60");
    const { features } = parseBody(PublicFeatureListResponse, res.body);
    // Tests run outside production, so the bank and MCP switches are open to all; HOUSEHOLD_ENABLED
    // is unset, so household stays out, as do the areas that start off (FEATURE_DEFAULTS).
    expect(features).toEqual(
      FEATURE_KEYS.filter((key) => ![...CLOSED_HERE, "savings", "debt"].includes(key)),
    );
  });
});
