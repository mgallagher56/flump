import "reflect-metadata";
import { CreateBetaInviteResponse, FEATURE_KEYS, FeatureListResponse } from "@flump/api-contract";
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
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, truncateAll, USER_A } from "./support";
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
    // The admin makes the beta invite-only, so B joins through a link to be let in at all.
    const created = await h.call("post", "/beta/admin/invites", h.tokens.a, {});
    const { token } = parseBody(CreateBetaInviteResponse, created.body);
    expect((await h.call("post", "/beta/invites/redeem", h.tokens.b, { token })).status).toBe(200);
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
    const open = FEATURE_KEYS.filter((key) => key !== "household");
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
    // Listing tokens is never gated, so a user can always see and revoke what they made.
    expect((await h.call("get", "/mcp-tokens", h.tokens.b)).status).toBe(200);
    const rows = await h.dataSource.query(`SELECT count(*)::int AS n FROM "mcp_tokens"`);
    expect(rows[0].n).toBe(0);
  });
});
