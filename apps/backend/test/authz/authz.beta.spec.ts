import "reflect-metadata";
import {
  AccountExportDocument,
  AdminPlusResponse,
  EntitlementsResponse,
  SendLegalNoticesResponse,
} from "@flump/api-contract";
import { legalPage } from "@flump/business-details/legal-pages";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, sansRequestId, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * The owner's admin routes, real AppModule on real Postgres. USER_A is the only admin
 * (BETA_ADMIN_USER_IDS), USER_B any other person. Covers authentication on every admin route, the
 * 404 of an unknown route for anyone who is not an admin, and the switches themselves.
 */
const dbMode = resolveDbTestMode(process.env);

describe.skipIf(dbMode === "skip")("authz: admin routes (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" = "idor") => exercised.add(`${key}:${kind}`);

  beforeAll(async () => {
    h = await bootAuthzHarness({ env: { BETA_ADMIN_USER_IDS: USER_A } });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "covered" && row.spec === "beta")
      .flatMap(([key]) => [`${key}:authn`, `${key}:idor`])
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
  });

  const unknownRoute = async (method: "get" | "post" | "delete", path: string) =>
    sansRequestId((await h.call(method, path, h.tokens.b)).body);

  describe("authentication (every admin route)", () => {
    const routes: Array<{
      key: string;
      method: "get" | "post" | "delete";
      path: string;
      body?: object;
    }> = [
      { key: "GET /beta/admin", method: "get", path: "/beta/admin" },
      { key: "GET /beta/admin/plus", method: "get", path: "/beta/admin/plus" },
      {
        key: "POST /beta/admin/plus",
        method: "post",
        path: "/beta/admin/plus",
        body: { enabled: true },
      },
      {
        key: "POST /beta/admin/legal-notices",
        method: "post",
        path: "/beta/admin/legal-notices",
        body: { document: "terms", dryRun: true },
      },
    ];

    it.each(routes.map((r) => [r.key, r] as const))(
      "%s: no, expired and dev-bypass tokens get 401, nothing written",
      async (_key, route) => {
        for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
          const res = await h.call(route.method, route.path, token, route.body);
          expect(res.status, `${route.key}`).toBe(401);
        }
        const [{ n }] = await h.dataSource.query(`SELECT count(*) AS n FROM entitlement_grants`);
        expect(Number(n)).toBe(0);
        ran(route.key, "authn");
      },
    );
  });

  it("the admin routes answer a person who is not an admin exactly as an unknown route", async () => {
    const cases: Array<{ key: string; method: "get" | "post" | "delete"; path: string }> = [
      { key: "GET /beta/admin", method: "get", path: "/beta/admin" },
      { key: "GET /beta/admin/plus", method: "get", path: "/beta/admin/plus" },
      {
        key: "POST /beta/admin/plus",
        method: "post",
        path: "/beta/admin/plus",
      },
      {
        key: "POST /beta/admin/legal-notices",
        method: "post",
        path: "/beta/admin/legal-notices",
      },
    ];
    for (const c of cases) {
      const res = await h.call(c.method, c.path, h.tokens.b);
      expect(res.status, c.key).toBe(404);
      const unknown = await unknownRoute(c.method, c.path.replace("/beta/admin", "/beta/nothing"));
      expect(sansRequestId(res.body), c.key).toEqual(unknown);
    }
    const status = await h.call("get", "/beta/admin", h.tokens.a);
    expect(status.status).toBe(200);
    expect(status.body).toEqual({ admin: true });
    ran("GET /beta/admin");
  });

  it("admin manual Plus switch grants only to the caller, rejects userId, audits changes, exports, and never deletes other grants", async () => {
    // Rejects unknown userId key in strict body and writes nothing for anyone.
    const probe = await h.call("post", "/beta/admin/plus", h.tokens.a, {
      enabled: true,
      userId: USER_B,
    });
    expect(probe.status).toBe(400);
    expect(probe.body.code).toBe("validation_failed");
    expect(probe.body.issues).toEqual([
      expect.objectContaining({ path: "body.userId", code: "unrecognized_keys" }),
    ]);
    const [{ n: initialGrants }] = await h.dataSource.query(
      `SELECT count(*)::int AS n FROM entitlement_grants`,
    );
    expect(initialGrants).toBe(0);

    // GET before any grant: the switch is off.
    const before = await h.call("get", "/beta/admin/plus", h.tokens.a);
    expect(before.status).toBe(200);
    expect(parseBody(AdminPlusResponse, before.body)).toEqual({
      enabled: false,
      entitlements: { plus: false, until: null, source: null, shared: false },
    });

    // Enable manual Plus for admin caller (USER_A).
    const on = await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: true });
    expect(on.status).toBe(200);
    expect(parseBody(AdminPlusResponse, on.body)).toEqual({
      enabled: true,
      entitlements: { plus: true, until: null, source: "manual", shared: false },
    });

    // GET /me/entitlements agrees for caller and stays false for USER_B.
    expect(
      parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", h.tokens.a)).body),
    ).toEqual({ plus: true, until: null, source: "manual", shared: false });
    expect(
      parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", h.tokens.b)).body),
    ).toEqual({ plus: false, until: null, source: null, shared: false });

    const grantRows = await h.dataSource.query(
      `SELECT user_id, source, plan, provider_ref, status, current_period_end
       FROM entitlement_grants WHERE user_id = $1`,
      [USER_A],
    );
    expect(grantRows).toEqual([
      {
        user_id: USER_A,
        source: "manual",
        plan: "manual",
        provider_ref: `admin:${USER_A}`,
        status: "active",
        current_period_end: null,
      },
    ]);

    // Repeat ON is idempotent and writes no second audit row.
    const repeatOn = await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: true });
    expect(repeatOn.status).toBe(200);
    expect(parseBody(AdminPlusResponse, repeatOn.body)).toEqual({
      enabled: true,
      entitlements: { plus: true, until: null, source: "manual", shared: false },
    });
    const grantedAudits = await h.dataSource.query(
      `SELECT action, metadata FROM audit_events WHERE user_id = $1 AND action = 'entitlement.manual_granted'`,
      [USER_A],
    );
    expect(grantedAudits).toHaveLength(1);

    // Account export includes the manual grant.
    const exported = await h.call("get", "/user-profile/export", h.tokens.a);
    expect(exported.status).toBe(200);
    const doc = parseBody(AccountExportDocument, exported.body);
    expect(doc.entitlementGrants).toEqual([
      expect.objectContaining({
        source: "manual",
        plan: "manual",
        providerRef: `admin:${USER_A}`,
        status: "active",
        currentPeriodEnd: null,
      }),
    ]);

    // With another open-ended grant made before the admin one, the entitlement may name either as
    // its source; the switch state comes from the admin grant alone, so it reads on and can be
    // turned off.
    expect((await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: false })).status).toBe(
      200,
    );
    await h.dataSource.query(
      `INSERT INTO entitlement_grants (user_id, source, plan, provider_ref, status, current_period_end)
       VALUES ($1, 'stripe', 'manual', $2, 'active', NULL)`,
      [USER_A, `pi_${USER_A}`],
    );
    const onWithOther = await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: true });
    expect(parseBody(AdminPlusResponse, onWithOther.body)).toMatchObject({
      enabled: true,
      entitlements: { plus: true, until: null },
    });
    const withOther = await h.call("get", "/beta/admin/plus", h.tokens.a);
    expect(parseBody(AdminPlusResponse, withOther.body)).toMatchObject({
      enabled: true,
      entitlements: { plus: true, until: null },
    });
    const offWithOther = await h.call("post", "/beta/admin/plus", h.tokens.a, {
      enabled: false,
    });
    expect(parseBody(AdminPlusResponse, offWithOther.body)).toEqual({
      enabled: false,
      entitlements: { plus: true, until: null, source: "stripe", shared: false },
    });
    await h.dataSource.query(
      `DELETE FROM entitlement_grants WHERE user_id = $1 AND source = 'stripe'`,
      [USER_A],
    );
    expect((await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: true })).status).toBe(
      200,
    );

    // Insert a separate Stripe grant for USER_A; turning manual Plus off deletes only the manual grant.
    const futureEnd = new Date("2028-06-01T00:00:00.000Z");
    await h.dataSource.query(
      `INSERT INTO entitlement_grants (user_id, source, plan, provider_ref, status, current_period_end)
       VALUES ($1, 'stripe', 'annual', $2, 'active', $3)`,
      [USER_A, `sub_${USER_A}`, futureEnd],
    );
    const offWithStripe = await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: false });
    expect(offWithStripe.status).toBe(200);
    expect(parseBody(AdminPlusResponse, offWithStripe.body)).toEqual({
      enabled: false,
      entitlements: { plus: true, until: futureEnd.toISOString(), source: "stripe", shared: false },
    });

    // Without the Stripe grant, toggling off returns free plan and GET /me/entitlements agrees.
    await h.dataSource.query(
      `DELETE FROM entitlement_grants WHERE user_id = $1 AND source = 'stripe'`,
      [USER_A],
    );
    expect((await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: true })).status).toBe(
      200,
    );
    const off = await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: false });
    expect(off.status).toBe(200);
    expect(parseBody(AdminPlusResponse, off.body)).toEqual({
      enabled: false,
      entitlements: { plus: false, until: null, source: null, shared: false },
    });
    expect(
      parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", h.tokens.a)).body),
    ).toEqual({ plus: false, until: null, source: null, shared: false });

    // Repeat OFF writes no extra audit row (4 removed audits from the four actual deletions).
    const repeatOff = await h.call("post", "/beta/admin/plus", h.tokens.a, { enabled: false });
    expect(repeatOff.status).toBe(200);
    const removedAudits = await h.dataSource.query(
      `SELECT action FROM audit_events WHERE user_id = $1 AND action = 'entitlement.manual_removed'`,
      [USER_A],
    );
    expect(removedAudits).toHaveLength(4);
    ran("GET /beta/admin/plus");
    ran("POST /beta/admin/plus");
  });

  it("the admin counts legal notices on a dry run; a real send says email is off; nothing is recorded", async () => {
    // The harness users agreed to the newest terms; one more person agreed to 0.1 only, so is due
    // the email about the newest terms.
    await h.dataSource.query(
      `INSERT INTO terms_acceptances (user_id, terms_version, privacy_notice_version) VALUES ($1, '0.1', '0.1')`,
      [["user", "legal", String(Date.now())].join("_")],
    );
    const dry = await h.call("post", "/beta/admin/legal-notices", h.tokens.a, {
      document: "terms",
      dryRun: true,
    });
    expect(dry.status).toBe(200);
    expect(parseBody(SendLegalNoticesResponse, dry.body)).toMatchObject({
      document: "terms",
      // The newest terms version, whichever it is: this test is about access, not versions.
      version: legalPage("terms").history[0]?.version,
      mailConfigured: false,
      dryRun: true,
      pending: 1,
      sent: 0,
      remaining: 1,
    });
    const send = await h.call("post", "/beta/admin/legal-notices", h.tokens.a, {
      document: "terms",
      dryRun: false,
    });
    expect(send.status).toBe(503);
    expect(send.body.code).toBe("mail_not_configured");
    const bad = await h.call("post", "/beta/admin/legal-notices", h.tokens.a, {
      document: "cookies",
      dryRun: true,
    });
    expect(bad.status).toBe(400);
    const [{ n }] = await h.dataSource.query(`SELECT count(*)::int AS n FROM legal_notices`);
    expect(n).toBe(0);
    ran("POST /beta/admin/legal-notices");
  });
});
