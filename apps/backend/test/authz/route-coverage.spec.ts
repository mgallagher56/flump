import { describe, expect, it } from "vite-plus/test";
import {
  IP_OVERRIDE_RATE_LIMIT_CLASSES,
  IP_RATE_LIMIT,
  RATE_LIMIT_POLICIES,
} from "../../src/security/rate-limit.decorator";
import { ROUTE_MATRIX, UNGUARDED_ALLOWLIST } from "./matrix";
import { registeredRoutes } from "./routes";
import type { RegisteredRoute } from "./routes";

/**
 * Meta-test for the authorisation proof (E20-N22). No database needed.
 *
 * Fails when a controller route has no matrix row (so new routes cannot ship without an authz
 * decision), when a matrix row names a route that no longer exists, and when a route has no
 * AuthGuard while not on the allow-list.
 */
describe("authz route coverage", () => {
  const routes = registeredRoutes();

  it("finds the routes (guards against an empty enumeration passing vacuously)", () => {
    expect(routes.length).toBeGreaterThan(30);
  });

  it("has a matrix row for every registered route", () => {
    const missing = routes.map((r) => r.key).filter((key) => !(key in ROUTE_MATRIX));
    expect(missing, `routes with no row in test/authz/matrix.ts: ${missing.join(", ")}`).toEqual(
      [],
    );
  });

  it("has no matrix row for a route that does not exist", () => {
    const real = new Set(routes.map((r) => r.key));
    const stale = Object.keys(ROUTE_MATRIX).filter((key) => !real.has(key));
    expect(stale, `matrix rows with no route: ${stale.join(", ")}`).toEqual([]);
  });

  it("has no unguarded route outside the allow-list", () => {
    const unguarded = routes.filter((r) => !r.guarded).map((r) => r.key);
    const offenders = unguarded.filter((key) => !UNGUARDED_ALLOWLIST.includes(key));
    expect(offenders, `routes without AuthGuard: ${offenders.join(", ")}`).toEqual([]);
  });

  it("keeps the allow-list and the public rows identical, and never lists a guarded route", () => {
    const publicRows = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.status === "public")
      .map(([key]) => key)
      .sort();
    expect([...UNGUARDED_ALLOWLIST].sort()).toEqual(publicRows);
    const guarded = new Set(routes.filter((r) => r.guarded).map((r) => r.key));
    expect(UNGUARDED_ALLOWLIST.filter((key) => guarded.has(key))).toEqual([]);
  });

  it("detects an unguarded route (self-test of the detector)", () => {
    const fake: Array<RegisteredRoute> = [
      {
        key: "GET /secret",
        guarded: false,
        allowUninvited: false,
        allowWithoutTerms: null,
        publicWebhook: null,
        rateLimitClass: null,
      },
    ];
    const offenders = fake.filter((r) => !r.guarded && !UNGUARDED_ALLOWLIST.includes(r.key));
    expect(offenders).toHaveLength(1);
  });

  it("allows @PublicWebhook only on the listed webhook routes, each with a reason", () => {
    const webhooks = routes.filter((r) => r.publicWebhook !== null);
    expect(webhooks.map((r) => r.key).sort()).toEqual([
      "POST /webhooks/resend",
      "POST /webhooks/revenuecat",
      "POST /webhooks/stripe",
    ]);
    for (const route of webhooks) {
      expect(route.guarded, route.key).toBe(false);
      expect(route.publicWebhook?.trim().length ?? 0, route.key).toBeGreaterThan(20);
    }
  });

  it("replaces the per-IP ceiling only on the Stripe webhook and, with a lower one, on share links", () => {
    // A class in IP_OVERRIDE_RATE_LIMIT_CLASSES replaces the 300/min per-IP ceiling in
    // IpRateLimitGuard with its own (3,000/min for stripeWebhook). Only the signed Stripe webhook
    // may carry that one; on any other route it would raise that route's per-IP ceiling tenfold.
    // splitLinkOpen lowers it, for the public route that reads a whole Split costs group.
    const overrides = new Set<string>(IP_OVERRIDE_RATE_LIMIT_CLASSES);
    const lifted = routes
      .filter((r) => r.rateLimitClass !== null && overrides.has(r.rateLimitClass))
      .map((r) => `${r.key} (${r.rateLimitClass})`);
    expect(lifted.sort()).toEqual([
      "POST /split-links/open (splitLinkOpen)",
      "POST /webhooks/stripe (stripeWebhook)",
    ]);
    const [general] = IP_RATE_LIMIT;
    const [open] = RATE_LIMIT_POLICIES.splitLinkOpen;
    expect(open.windowMs).toBe(general?.windowMs);
    expect(open.limit).toBeLessThan(general?.limit ?? 0);
  });

  it("reads a route's rate-limit class (self-test: the enumeration sees @RateLimit)", () => {
    const byKey = new Map(routes.map((r) => [r.key, r.rateLimitClass]));
    expect(byKey.get("DELETE /user-profile")).toBe("destructive");
    expect(byKey.get("GET /user-profile/export")).toBe("dataExport");
  });

  it("lets an uninvited caller through only to join, to sign out and to their own data rights", () => {
    // Redeeming an invite is how they join; a removed member must still be able to export their
    // data and delete their account (and learn whether they have any, so the page offers the
    // download only then; coordinator sign-off 28 Nov 2026), and the mobile app's Not invited
    // screen offers Sign out (E12 S2b). Nothing else may skip the beta refusal.
    expect(
      routes
        .filter((r) => r.allowUninvited)
        .map((r) => r.key)
        .sort(),
    ).toEqual([
      "DELETE /user-profile",
      "GET /user-profile/export",
      "GET /user-profile/export/csv",
      "GET /user-profile/export/summary",
      "POST /beta/invites/redeem",
      "POST /session/sign-out",
    ]);
  });

  it("lets a caller who has not agreed to the terms through only on the listed routes, each with a reason", () => {
    // Terms acceptance. Every AuthGuard route runs the terms check unless marked
    // @AllowWithoutTerms(reason); /mcp and its REST route check the token owner's agreement in
    // McpTokenService.findTokenByHash. A person who does not agree must still be able to read and
    // record the agreement, get a copy of their data, delete their account and sign out (the mobile
    // Terms screen offers Sign out, E12 S2b); an invite is redeemed before the terms are shown. Adding a route here needs the coordinator's sign-off
    // (AGENTS.md section 15).
    const exempt = routes.filter((r) => r.allowWithoutTerms !== null);
    expect(exempt.map((r) => r.key).sort()).toEqual([
      "DELETE /user-profile",
      "GET /user-profile/export",
      "GET /user-profile/export/csv",
      "GET /user-profile/export/summary",
      "GET /user-profile/terms-acceptance",
      "POST /beta/invites/redeem",
      "POST /session/sign-out",
      "POST /user-profile/terms-acceptance",
    ]);
    for (const route of exempt) {
      expect(route.guarded, route.key).toBe(true);
      expect(route.allowWithoutTerms?.trim().length ?? 0, route.key).toBeGreaterThan(20);
    }
  });
});
