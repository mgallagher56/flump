import { describe, expect, it } from "vite-plus/test";
import {
  flumpUserIdFrom,
  planForProduct,
  planRevenueCatEvent,
  revenueCatAuthMatches,
  revenueCatWebhookAuth,
  RevenueCatWebhookBody,
} from "./revenuecat";
import type { RevenueCatEvent } from "./revenuecat";

const USER = "user_01JRCTEST";
// 2027-01-20T00:00:00.000Z in milliseconds since the epoch.
const EXPIRES_MS = Date.UTC(2027, 0, 20);

const event = (overrides: Partial<RevenueCatEvent> = {}): RevenueCatEvent => ({
  id: "evt-1",
  type: "INITIAL_PURCHASE",
  app_user_id: USER,
  product_id: "flump_plus_monthly",
  store: "APP_STORE",
  environment: "PRODUCTION",
  expiration_at_ms: EXPIRES_MS,
  original_transaction_id: "1000000001",
  transaction_id: "1000000009",
  ...overrides,
});

describe("planForProduct", () => {
  it("maps the three product ids, strips a Play base plan, and refuses anything else", () => {
    expect(planForProduct("flump_plus_monthly")).toBe("monthly");
    expect(planForProduct("flump_plus_annual")).toBe("annual");
    expect(planForProduct("flump_plus_lifetime")).toBe("lifetime");
    expect(planForProduct("flump_plus_annual:annual-base")).toBe("annual");
    expect(planForProduct("flump_plus_weekly")).toBeNull();
    expect(planForProduct("toString")).toBeNull();
    expect(planForProduct(null)).toBeNull();
  });
});

describe("flumpUserIdFrom", () => {
  it("refuses anonymous, blank and oversized ids and keeps a Flump id", () => {
    expect(flumpUserIdFrom(USER)).toBe(USER);
    expect(flumpUserIdFrom("$RCAnonymousID:8b1c")).toBeNull();
    expect(flumpUserIdFrom("  ")).toBeNull();
    expect(flumpUserIdFrom(undefined)).toBeNull();
    expect(flumpUserIdFrom("u".repeat(255))).toBe("u".repeat(255));
    expect(flumpUserIdFrom("u".repeat(256))).toBeNull();
  });
});

describe("revenueCatAuthMatches and revenueCatWebhookAuth", () => {
  const secret = ["Bearer", "rc", Math.random().toString(36).slice(2)].join(" ");

  it("accepts only the exact secret (outer spaces trimmed)", () => {
    expect(revenueCatAuthMatches(secret, secret)).toBe(true);
    expect(revenueCatAuthMatches(` ${secret} `, secret)).toBe(true);
    expect(revenueCatAuthMatches(`${secret}x`, secret)).toBe(false);
    expect(revenueCatAuthMatches(secret.slice(0, -1), secret)).toBe(false);
    expect(revenueCatAuthMatches(undefined, secret)).toBe(false);
    expect(revenueCatAuthMatches([secret], secret)).toBe(false);
  });

  it("reads the secret from the env and treats blank as unset", () => {
    expect(revenueCatWebhookAuth({ REVENUECAT_WEBHOOK_AUTH: ` ${secret} ` })).toBe(secret);
    expect(revenueCatWebhookAuth({ REVENUECAT_WEBHOOK_AUTH: "   " })).toBeNull();
    expect(revenueCatWebhookAuth({})).toBeNull();
  });
});

describe("RevenueCatWebhookBody", () => {
  it("keeps unknown fields out of the way and needs an event id and type", () => {
    const ok = RevenueCatWebhookBody.safeParse({
      api_version: "1.0",
      event: { ...event(), aliases: ["a"], price: 4.99 },
    });
    expect(ok.success).toBe(true);
    expect(RevenueCatWebhookBody.safeParse({ event: { type: "RENEWAL" } }).success).toBe(false);
    expect(RevenueCatWebhookBody.safeParse({}).success).toBe(false);
  });
});

describe("planRevenueCatEvent", () => {
  it.each([
    "INITIAL_PURCHASE",
    "RENEWAL",
    "UNCANCELLATION",
    "SUBSCRIPTION_EXTENDED",
    "BILLING_ISSUE",
  ])("%s keeps a subscription active until expiration_at_ms", (type) => {
    expect(planRevenueCatEvent(event({ type }))).toEqual({
      kind: "activate",
      userId: USER,
      source: "app_store",
      plan: "monthly",
      providerRef: "1000000001",
      periodEnd: new Date("2027-01-20T00:00:00.000Z"),
    });
  });

  it("maps the store to the source: Play to play, Mac App Store to app_store, others ignored", () => {
    expect(planRevenueCatEvent(event({ store: "PLAY_STORE" }))).toMatchObject({ source: "play" });
    expect(planRevenueCatEvent(event({ store: "MAC_APP_STORE" }))).toMatchObject({
      source: "app_store",
    });
    expect(planRevenueCatEvent(event({ store: "STRIPE" }))).toEqual({
      kind: "ignore",
      reason: "unhandled_store",
    });
    expect(planRevenueCatEvent(event({ store: "PROMOTIONAL" }))).toEqual({
      kind: "ignore",
      reason: "unhandled_store",
    });
  });

  it("a cancellation that is not a refund stays on to expiration", () => {
    expect(
      planRevenueCatEvent(event({ type: "CANCELLATION", cancel_reason: "UNSUBSCRIBE" })),
    ).toMatchObject({ kind: "activate", periodEnd: new Date(EXPIRES_MS) });
  });

  it("a CUSTOMER_SUPPORT cancellation is a refund and ends the subscription", () => {
    expect(
      planRevenueCatEvent(event({ type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT" })),
    ).toEqual({
      kind: "end",
      userId: USER,
      source: "app_store",
      plan: "monthly",
      providerRef: "1000000001",
      periodEnd: new Date(EXPIRES_MS),
      endedReason: "refunded",
    });
  });

  it("EXPIRATION ends the subscription as expired", () => {
    expect(planRevenueCatEvent(event({ type: "EXPIRATION" }))).toMatchObject({
      kind: "end",
      endedReason: "expired",
    });
  });

  it("a lifetime purchase grants lifetime with no end, and only a refund ends it", () => {
    const lifetime = { product_id: "flump_plus_lifetime", expiration_at_ms: null };
    expect(planRevenueCatEvent(event({ ...lifetime, type: "NON_RENEWING_PURCHASE" }))).toEqual({
      kind: "activate",
      userId: USER,
      source: "app_store",
      plan: "lifetime",
      providerRef: "1000000001",
      periodEnd: null,
    });
    expect(
      planRevenueCatEvent(
        event({ ...lifetime, type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT" }),
      ),
    ).toMatchObject({ kind: "end", plan: "lifetime", periodEnd: null, endedReason: "refunded" });
    expect(planRevenueCatEvent(event({ ...lifetime, type: "EXPIRATION" }))).toEqual({
      kind: "ignore",
      reason: "lifetime_unchanged",
    });
  });

  it("a non-renewing purchase of a subscription product grants nothing", () => {
    expect(planRevenueCatEvent(event({ type: "NON_RENEWING_PURCHASE" }))).toEqual({
      kind: "ignore",
      reason: "unrecognised_product",
    });
  });

  it("ignores anonymous users, unknown products, a missing transaction and a missing expiry", () => {
    expect(planRevenueCatEvent(event({ app_user_id: "$RCAnonymousID:abc" }))).toEqual({
      kind: "ignore",
      reason: "anonymous_user",
    });
    expect(planRevenueCatEvent(event({ product_id: "other_app_pro" }))).toEqual({
      kind: "ignore",
      reason: "unrecognised_product",
    });
    expect(
      planRevenueCatEvent(event({ original_transaction_id: null, transaction_id: null })),
    ).toEqual({ kind: "ignore", reason: "missing_transaction" });
    expect(planRevenueCatEvent(event({ expiration_at_ms: null }))).toEqual({
      kind: "ignore",
      reason: "missing_expiration",
    });
  });

  it("falls back to transaction_id when original_transaction_id is missing", () => {
    expect(planRevenueCatEvent(event({ original_transaction_id: null }))).toMatchObject({
      providerRef: "1000000009",
    });
  });

  it.each(["PRODUCT_CHANGE", "SUBSCRIPTION_PAUSED", "TEST", "TEMPORARY_ENTITLEMENT_GRANT"])(
    "%s changes nothing",
    (type) => {
      expect(planRevenueCatEvent(event({ type }))).toEqual({
        kind: "ignore",
        reason: "unhandled_type",
      });
    },
  );

  it("TRANSFER moves grants from the named users to the one target, never from anonymous ids", () => {
    expect(
      planRevenueCatEvent(
        event({
          type: "TRANSFER",
          transferred_from: ["user_old", "$RCAnonymousID:x", "user_old"],
          transferred_to: [USER],
        }),
      ),
    ).toEqual({ kind: "transfer", fromUserIds: ["user_old"], toUserId: USER });
    expect(
      planRevenueCatEvent(
        event({ type: "TRANSFER", transferred_from: ["$RCAnonymousID:x"], transferred_to: [USER] }),
      ),
    ).toEqual({ kind: "ignore", reason: "transfer_from_anonymous" });
    expect(
      planRevenueCatEvent(
        event({ type: "TRANSFER", transferred_from: ["user_old"], transferred_to: ["a", "b"] }),
      ),
    ).toEqual({ kind: "ignore", reason: "transfer_target_unclear" });
    expect(
      planRevenueCatEvent(
        event({
          type: "TRANSFER",
          transferred_from: ["user_old"],
          transferred_to: ["$RCAnonymousID:y"],
        }),
      ),
    ).toEqual({ kind: "ignore", reason: "transfer_target_unclear" });
  });
});
