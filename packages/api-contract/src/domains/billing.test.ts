import { describe, expect, it } from "vite-plus/test";
import { findRoute } from "../manifest.js";
import { checkAgainst } from "../validate.js";
import {
  AdminPlusResponse,
  BillingSessionUrlResponse,
  CreateCheckoutRequest,
  CreatePortalRequest,
  EntitlementsResponse,
  SetAdminPlusRequest,
  StripeWebhookResponse,
} from "./billing.js";

describe("billing contract schemas", () => {
  it("validates GET /me/entitlements responses strictly", () => {
    expect(
      checkAgainst(EntitlementsResponse, { plus: false, until: null, source: null, shared: false })
        .ok,
    ).toBe(true);
    expect(
      checkAgainst(EntitlementsResponse, {
        plus: true,
        until: "2027-01-16T00:00:00.000Z",
        source: "stripe",
        shared: false,
      }).ok,
    ).toBe(true);
    expect(
      checkAgainst(EntitlementsResponse, {
        plus: true,
        until: null,
        source: "manual",
        shared: false,
      }).ok,
    ).toBe(true);
    expect(
      checkAgainst(EntitlementsResponse, {
        plus: true,
        until: null,
        source: "other",
        shared: false,
      }).ok,
    ).toBe(false);
    expect(
      checkAgainst(EntitlementsResponse, {
        plus: true,
        until: null,
        source: null,
        extra: 1,
      }).ok,
    ).toBe(false);
  });

  it("validates checkout and portal request and response shapes", () => {
    for (const plan of ["monthly", "annual"] as const) {
      expect(checkAgainst(CreateCheckoutRequest, { plan }).ok).toBe(true);
    }
    expect(checkAgainst(CreateCheckoutRequest, { plan: "manual" }).ok).toBe(false);
    // Dropped before it was ever sold (owner, 22 December 2026).
    expect(checkAgainst(CreateCheckoutRequest, { plan: "lifetime" }).ok).toBe(false);
    expect(checkAgainst(CreateCheckoutRequest, { plan: "monthly", extra: true }).ok).toBe(false);
    expect(checkAgainst(CreatePortalRequest, {}).ok).toBe(true);
    expect(checkAgainst(CreatePortalRequest, { extra: 1 }).ok).toBe(false);
    expect(
      checkAgainst(BillingSessionUrlResponse, { url: "https://checkout.stripe.com/pay/session-1" })
        .ok,
    ).toBe(true);
    expect(checkAgainst(BillingSessionUrlResponse, { url: "not-a-url" }).ok).toBe(false);
    expect(checkAgainst(StripeWebhookResponse, { received: true }).ok).toBe(true);
    expect(checkAgainst(StripeWebhookResponse, { received: false }).ok).toBe(false);
  });

  it("keeps GET /me/entitlements unflagged and gates checkout and portal behind plus", () => {
    expect(findRoute("GET", "me/entitlements")?.feature).toBeUndefined();
    expect(findRoute("POST", "billing/checkout")?.feature).toBe("plus");
    expect(findRoute("POST", "billing/portal")?.feature).toBe("plus");
    expect(findRoute("POST", "webhooks/stripe")?.auth).toBe("public");
  });

  it("validates POST /beta/admin/plus strictly and keeps it unflagged", () => {
    expect(checkAgainst(SetAdminPlusRequest, { enabled: true }).ok).toBe(true);
    expect(checkAgainst(SetAdminPlusRequest, { enabled: false }).ok).toBe(true);
    expect(checkAgainst(SetAdminPlusRequest, { enabled: true, userId: "other" }).ok).toBe(false);
    expect(checkAgainst(SetAdminPlusRequest, {}).ok).toBe(false);
    expect(checkAgainst(SetAdminPlusRequest, { enabled: "true" }).ok).toBe(false);
    const route = findRoute("POST", "beta/admin/plus");
    expect(route).toMatchObject({
      id: "billing.setAdminPlus",
      auth: "user",
      ownership: "user",
      status: 200,
    });
    expect(route?.feature).toBeUndefined();
    expect(route?.response).toBe(AdminPlusResponse);
  });

  it("reads the admin Plus switch on GET /beta/admin/plus with enabled apart from the source", () => {
    const openEnded = { plus: true, until: null, source: "manual", shared: false };
    expect(checkAgainst(AdminPlusResponse, { enabled: true, entitlements: openEnded }).ok).toBe(
      true,
    );
    expect(checkAgainst(AdminPlusResponse, { entitlements: openEnded }).ok).toBe(false);
    expect(checkAgainst(AdminPlusResponse, { enabled: "true", entitlements: openEnded }).ok).toBe(
      false,
    );
    expect(
      checkAgainst(AdminPlusResponse, { enabled: true, entitlements: openEnded, extra: 1 }).ok,
    ).toBe(false);
    const route = findRoute("GET", "beta/admin/plus");
    expect(route).toMatchObject({ id: "billing.getAdminPlus", auth: "user", ownership: "user" });
    expect(route?.feature).toBeUndefined();
    expect(route?.response).toBe(AdminPlusResponse);
  });
});
