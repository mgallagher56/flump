import "reflect-metadata";
import {
  AccountExportDocument,
  AdminPlusResponse,
  BetaInviteListResponse,
  CreateBetaInviteResponse,
  EntitlementsResponse,
  SendLegalNoticesResponse,
} from "@flump/api-contract";
import { legalPage } from "@flump/business-details";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { BetaPeopleService } from "../../src/beta/beta-people.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import {
  bootAuthzHarness,
  expectProbeRejected,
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
 * Invite links for the invite-only beta, real AppModule on real Postgres. USER_A is the only
 * admin (BETA_ADMIN_USER_IDS), which makes the beta invite-only; USER_B starts uninvited. Covers
 * authentication on every beta route, the admin-only 404, and redeeming end to end: joined,
 * already-member (link untouched), the one 410 for used, cancelled, expired and unknown links,
 * removal (refused at once) and re-invite.
 */
const dbMode = resolveDbTestMode(process.env);

describe.skipIf(dbMode === "skip")("authz: beta invite links (real Postgres)", () => {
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

  /** A new link made by the admin. */
  const createInvite = async (label?: string) => {
    const res = await h.call("post", "/beta/admin/invites", h.tokens.a, label ? { label } : {});
    expect(res.status).toBe(201);
    return parseBody(CreateBetaInviteResponse, res.body);
  };
  const redeemAsB = (token: string) =>
    h.call("post", "/beta/invites/redeem", h.tokens.b, { token });
  /** A route every member may use, to tell "in the beta" from "refused". */
  const bCanUseTheApp = async () => (await h.call("get", "/mcp-tokens", h.tokens.b)).status;
  const unknownRoute = async (method: "get" | "post" | "delete", path: string) =>
    sansRequestId((await h.call(method, path, h.tokens.b)).body);

  describe("authentication (every beta route)", () => {
    const routes: Array<{
      key: string;
      method: "get" | "post" | "delete";
      path: string;
      body?: object;
    }> = [
      {
        key: "POST /beta/invites/redeem",
        method: "post",
        path: "/beta/invites/redeem",
        body: { token: "a".repeat(43) },
      },
      { key: "GET /beta/admin", method: "get", path: "/beta/admin" },
      { key: "GET /beta/admin/invites", method: "get", path: "/beta/admin/invites" },
      { key: "POST /beta/admin/invites", method: "post", path: "/beta/admin/invites", body: {} },
      {
        key: "DELETE /beta/admin/invites/:id",
        method: "delete",
        path: `/beta/admin/invites/${MISSING_ID}`,
      },
      { key: "GET /beta/admin/members", method: "get", path: "/beta/admin/members" },
      {
        key: "DELETE /beta/admin/members/:userId",
        method: "delete",
        path: `/beta/admin/members/${USER_B}`,
      },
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
        const [{ n }] = await h.dataSource.query(
          `SELECT (SELECT count(*) FROM beta_invites) + (SELECT count(*) FROM beta_members) + (SELECT count(*) FROM entitlement_grants) AS n`,
        );
        expect(Number(n)).toBe(0);
        ran(route.key, "authn");
      },
    );
  });

  it("an uninvited caller is refused everywhere but redeem; joining lets them in", async () => {
    const invite = await createInvite("For B");
    expect(invite.token).toMatch(/^[A-Za-z0-9_-]{43}$/);
    // The requests the web app makes for a signed-up, never-invited person: the gate's profile
    // read (refused), then the summary for the not-invited page. Nothing to download, and the
    // refused read made no profile row.
    expect((await h.call("get", "/user-profile", h.tokens.b)).body.code).toBe("not_invited");
    const summary = await h.call("get", "/user-profile/export/summary", h.tokens.b);
    expect(summary.status).toBe(200);
    expect(summary.body).toEqual({ hasData: false });
    const [{ n: profileRows }] = await h.dataSource.query(
      `SELECT count(*)::int AS n FROM user_profiles WHERE user_id = $1`,
      [USER_B],
    );
    expect(profileRows).toBe(0);
    const refused = await h.call("get", "/mcp-tokens", h.tokens.b);
    expect(refused.status).toBe(403);
    expect(refused.body.code ?? refused.body.error).toBe("not_invited");

    // The raw token is never stored: only its hash.
    const [row] = await h.dataSource.query(`SELECT token_hash FROM beta_invites WHERE id = $1`, [
      invite.id,
    ]);
    expect(row.token_hash).not.toContain(invite.token);
    expect(row.token_hash).toMatch(/^[0-9a-f]{64}$/);

    // A strict body: a caller cannot name another user.
    expectProbeRejected(
      await h.call("post", "/beta/invites/redeem", h.tokens.b, {
        token: invite.token,
        id: MISSING_ID,
        userId: USER_A,
      }),
    );

    const joined = await redeemAsB(invite.token);
    expect(joined.status).toBe(200);
    expect(joined.body).toEqual({ status: "joined" });
    expect(await bCanUseTheApp()).toBe(200);

    // A second link while already a member: nothing changes and the link stays unused.
    const spare = await createInvite();
    expect((await redeemAsB(spare.token)).body).toEqual({ status: "already-member" });
    const list = await h.call("get", "/beta/admin/invites", h.tokens.a);
    expect(list.status).toBe(200);
    const statuses = Object.fromEntries(
      parseBody(BetaInviteListResponse, list.body).invites.map((i) => [i.id, i.status]),
    );
    expect(statuses).toEqual({ [invite.id]: "used", [spare.id]: "unused" });

    // The admin is always in: already-member, and the link is not used up.
    const adminTry = await h.call("post", "/beta/invites/redeem", h.tokens.a, {
      token: spare.token,
    });
    expect(adminTry.body).toEqual({ status: "already-member" });
    ran("POST /beta/invites/redeem");
  });

  it("used, cancelled, expired and unknown links all get the same 410", async () => {
    const used = await createInvite();
    const cancelled = await createInvite();
    const expired = await createInvite();
    expect((await redeemAsB(used.token)).status).toBe(200);
    // B leaves, so the next tries are judged on the link alone.
    expect((await h.call("delete", `/beta/admin/members/${USER_B}`, h.tokens.a)).status).toBe(200);
    expect((await h.call("delete", `/beta/admin/invites/${cancelled.id}`, h.tokens.a)).status).toBe(
      200,
    );
    await h.dataSource.query(
      `UPDATE beta_invites SET expires_at = now() - interval '1 second' WHERE id = $1`,
      [expired.id],
    );
    const bodies = [];
    for (const token of [used.token, cancelled.token, expired.token, "z".repeat(43)]) {
      const res = await redeemAsB(token);
      expect(res.status).toBe(410);
      bodies.push(sansRequestId(res.body));
    }
    expect(new Set(bodies.map((b) => JSON.stringify(b))).size).toBe(1);
    expect(bodies[0]).toMatchObject({ message: "This invite link cannot be used." });
    // None of them let B back in.
    expect(await bCanUseTheApp()).toBe(403);
  });

  it("removing a member refuses them at once; a new link brings them back", async () => {
    const first = await createInvite("First");
    expect((await redeemAsB(first.token)).status).toBe(200);
    const members = await h.call("get", "/beta/admin/members", h.tokens.a);
    expect(members.status).toBe(200);
    expect(members.body.members).toEqual([
      { userId: USER_B, label: "First", addedAt: expect.any(String), name: null, email: null },
    ]);
    ran("GET /beta/admin/members");

    // With an email to show: the admin sees it, a member asking for the list gets the bare 404.
    const sample = `b@${["example", "com"].join(".")}`;
    const people = h.app.get(BetaPeopleService);
    const lookup = vi
      .spyOn(people, "contactsFor")
      .mockResolvedValue(new Map([[USER_B, { email: sample, name: "Person B" }]]));
    const shown = await h.call("get", "/beta/admin/members", h.tokens.a);
    expect(shown.body.members[0]).toMatchObject({ name: "Person B", email: sample });
    const refused = await h.call("get", "/beta/admin/members", h.tokens.b);
    expect(refused.status).toBe(404);
    expect(JSON.stringify(refused.body)).not.toContain(sample);
    lookup.mockRestore();

    expect((await h.call("delete", `/beta/admin/members/${USER_B}`, h.tokens.a)).body).toEqual({
      success: true,
    });
    expect(await bCanUseTheApp()).toBe(403);
    // Removing again, or someone who never joined: the same 404.
    expect((await h.call("delete", `/beta/admin/members/${USER_B}`, h.tokens.a)).status).toBe(404);
    expect((await h.call("delete", `/beta/admin/members/user_nobody`, h.tokens.a)).status).toBe(
      404,
    );
    expect((await h.call("get", "/beta/admin/members", h.tokens.a)).body).toEqual({ members: [] });

    const second = await createInvite("Second");
    expect((await redeemAsB(second.token)).body).toEqual({ status: "joined" });
    expect(await bCanUseTheApp()).toBe(200);
    const again = await h.call("get", "/beta/admin/members", h.tokens.a);
    expect(again.body.members).toEqual([
      { userId: USER_B, label: "Second", addedAt: expect.any(String), name: null, email: null },
    ]);
    ran("DELETE /beta/admin/members/:userId");
  });

  it("the admin routes answer a member who is not an admin exactly as an unknown route", async () => {
    const invite = await createInvite();
    expect((await redeemAsB(invite.token)).status).toBe(200);
    const cases: Array<{ key: string; method: "get" | "post" | "delete"; path: string }> = [
      { key: "GET /beta/admin", method: "get", path: "/beta/admin" },
      { key: "GET /beta/admin/invites", method: "get", path: "/beta/admin/invites" },
      { key: "POST /beta/admin/invites", method: "post", path: "/beta/admin/invites" },
      {
        key: "DELETE /beta/admin/invites/:id",
        method: "delete",
        path: `/beta/admin/invites/${invite.id}`,
      },
      {
        key: "DELETE /beta/admin/members/:userId",
        method: "delete",
        path: `/beta/admin/members/${USER_B}`,
      },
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
    // Nothing was created, cancelled or removed.
    expect(await bCanUseTheApp()).toBe(200);
    const [{ n }] = await h.dataSource.query(`SELECT count(*)::int AS n FROM beta_invites`);
    expect(n).toBe(1);

    const status = await h.call("get", "/beta/admin", h.tokens.a);
    expect(status.status).toBe(200);
    expect(status.body).toEqual({ admin: true });
    ran("GET /beta/admin");
  });

  it("the admin creates, lists and cancels links; only an unused link can be cancelled", async () => {
    const labelled = await createInvite("  For Sam  ");
    expect(labelled.label).toBe("For Sam");
    const plain = await createInvite();
    expect(plain.label).toBeNull();
    expect(
      (await h.call("post", "/beta/admin/invites", h.tokens.a, { label: "x".repeat(61) })).status,
    ).toBe(400);
    ran("POST /beta/admin/invites");

    const list = await h.call("get", "/beta/admin/invites", h.tokens.a);
    expect(list.status).toBe(200);
    // Newest first; never the token or its hash.
    expect(list.body.invites.map((i: { id: string }) => i.id)).toEqual([plain.id, labelled.id]);
    expect(JSON.stringify(list.body)).not.toContain(labelled.token);
    expect(Object.keys(list.body.invites[0]).sort()).toEqual(
      [
        "createdAt",
        "expiresAt",
        "id",
        "label",
        "status",
        "usedAt",
        "usedByEmail",
        "usedByName",
      ].sort(),
    );
    ran("GET /beta/admin/invites");

    expect((await h.call("delete", `/beta/admin/invites/${plain.id}`, h.tokens.a)).body).toEqual({
      success: true,
    });
    // Cancelled already, used, or unknown: one 404.
    expect((await h.call("delete", `/beta/admin/invites/${plain.id}`, h.tokens.a)).status).toBe(
      404,
    );
    expect((await redeemAsB(labelled.token)).status).toBe(200);
    expect((await h.call("delete", `/beta/admin/invites/${labelled.id}`, h.tokens.a)).status).toBe(
      404,
    );
    expect((await h.call("delete", `/beta/admin/invites/${MISSING_ID}`, h.tokens.a)).status).toBe(
      404,
    );
    const after = await h.call("get", "/beta/admin/invites", h.tokens.a);
    expect(
      Object.fromEntries(
        after.body.invites.map((i: { id: string; status: string }) => [i.id, i.status]),
      ),
    ).toEqual({ [plain.id]: "cancelled", [labelled.id]: "used" });
    ran("DELETE /beta/admin/invites/:id");
  });

  it("admin manual Plus switch grants only to the caller, rejects userId, audits changes, exports, and never deletes other grants", async () => {
    // USER_B joins the beta so their own entitlements read is allowed.
    expect((await redeemAsB((await createInvite()).token)).status).toBe(200);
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
