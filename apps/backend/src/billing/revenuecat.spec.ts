import { randomBytes } from "node:crypto";
import { describe, expect, it } from "vite-plus/test";
import {
  flumpUserIdFrom,
  planForProduct,
  planRevenueCatEvent,
  revenueCatAllowsSandbox,
  revenueCatAuthMatches,
  revenueCatWebhookAuth,
  RevenueCatWebhookBody,
} from "./revenuecat";
import type { RevenueCatEvent } from "./revenuecat";

// Sample ids and secrets are built at runtime (AGENTS.md section 15).
const USER = ["user", "01JRCTEST"].join("_");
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

const plan = (e: RevenueCatEvent) => planRevenueCatEvent(e, { allowSandbox: false });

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
  const secret = ["Bearer", "rc", randomBytes(8).toString("hex")].join(" ");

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
    expect(plan(event({ type }))).toEqual({
      kind: "activate",
      userIds: [USER],
      source: "app_store",
      plan: "monthly",
      providerRef: "1000000001",
      periodEnd: new Date("2027-01-20T00:00:00.000Z"),
      purchasedAt: null,
    });
  });

  it("maps the store to the source: Play to play, Mac App Store to app_store, others ignored", () => {
    expect(plan(event({ store: "PLAY_STORE" }))).toMatchObject({ source: "play" });
    expect(plan(event({ store: "MAC_APP_STORE" }))).toMatchObject({
      source: "app_store",
    });
    expect(plan(event({ store: "STRIPE" }))).toEqual({
      kind: "ignore",
      reason: "unhandled_store",
    });
    expect(plan(event({ store: "PROMOTIONAL" }))).toEqual({
      kind: "ignore",
      reason: "unhandled_store",
    });
  });

  it("a cancellation that is not a refund stays on to expiration", () => {
    expect(plan(event({ type: "CANCELLATION", cancel_reason: "UNSUBSCRIBE" }))).toMatchObject({
      kind: "activate",
      periodEnd: new Date(EXPIRES_MS),
    });
  });

  it("a CUSTOMER_SUPPORT cancellation is a refund and ends the subscription at the refund", () => {
    // 2026-12-21T09:30:00.000Z: the refund moment, kept apart from the expiry (2027-01-20).
    const refundedMs = Date.UTC(2026, 11, 21, 9, 30);
    expect(
      plan(
        event({
          type: "CANCELLATION",
          cancel_reason: "CUSTOMER_SUPPORT",
          event_timestamp_ms: refundedMs,
        }),
      ),
    ).toEqual({
      kind: "end",
      userIds: [USER],
      source: "app_store",
      plan: "monthly",
      providerRef: "1000000001",
      periodEnd: new Date("2026-12-21T09:30:00.000Z"),
      endedReason: "refunded",
    });
    // No timestamp: null, and the service writes now.
    expect(plan(event({ type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT" }))).toMatchObject({
      kind: "end",
      periodEnd: null,
      endedReason: "refunded",
    });
  });

  it("carries purchased_at_ms on an activation so a resubscribe after a refund can be told apart", () => {
    // 2026-12-22T00:00:00.000Z
    const boughtMs = Date.UTC(2026, 11, 22);
    expect(plan(event({ type: "RENEWAL", purchased_at_ms: boughtMs }))).toMatchObject({
      kind: "activate",
      purchasedAt: new Date("2026-12-22T00:00:00.000Z"),
    });
  });

  it("REFUND_REVERSED restores a subscription to expiration_at_ms and a lifetime with no end", () => {
    expect(plan(event({ type: "REFUND_REVERSED" }))).toEqual({
      kind: "restore",
      userIds: [USER],
      source: "app_store",
      plan: "monthly",
      providerRef: "1000000001",
      periodEnd: new Date("2027-01-20T00:00:00.000Z"),
    });
    expect(
      plan(
        event({
          type: "REFUND_REVERSED",
          product_id: "flump_plus_lifetime",
          expiration_at_ms: null,
        }),
      ),
    ).toMatchObject({ kind: "restore", plan: "lifetime", periodEnd: null });
    expect(plan(event({ type: "REFUND_REVERSED", expiration_at_ms: null }))).toEqual({
      kind: "ignore",
      reason: "missing_expiration",
    });
  });

  it("ignores a SANDBOX event unless sandbox is allowed, and grants it when it is", () => {
    const sandbox = event({ environment: "SANDBOX" });
    expect(plan(sandbox)).toEqual({ kind: "ignore", reason: "sandbox_not_allowed" });
    expect(
      plan(event({ environment: "SANDBOX", type: "TRANSFER", transferred_to: [USER] })),
    ).toEqual({ kind: "ignore", reason: "sandbox_not_allowed" });
    expect(planRevenueCatEvent(sandbox, { allowSandbox: true })).toMatchObject({
      kind: "activate",
      userIds: [USER],
    });
  });

  it("allows sandbox only when REVENUECAT_ALLOW_SANDBOX is exactly true", () => {
    expect(revenueCatAllowsSandbox({ REVENUECAT_ALLOW_SANDBOX: "true" })).toBe(true);
    expect(revenueCatAllowsSandbox({ REVENUECAT_ALLOW_SANDBOX: "TRUE" })).toBe(false);
    expect(revenueCatAllowsSandbox({ REVENUECAT_ALLOW_SANDBOX: "1" })).toBe(false);
    expect(revenueCatAllowsSandbox({ REVENUECAT_ALLOW_SANDBOX: " true" })).toBe(false);
    expect(revenueCatAllowsSandbox({})).toBe(false);
  });

  it("an anonymous app user id falls back to original_app_user_id and the Flump aliases", () => {
    expect(
      plan(
        event({
          app_user_id: "$RCAnonymousID:abc",
          original_app_user_id: "$RCAnonymousID:abc",
          aliases: ["$RCAnonymousID:abc", USER, "user_other", USER],
        }),
      ),
    ).toMatchObject({ kind: "activate", userIds: [USER, "user_other"] });
    expect(
      plan(event({ app_user_id: "$RCAnonymousID:abc", original_app_user_id: "user_first" })),
    ).toMatchObject({ kind: "activate", userIds: ["user_first"] });
    // A Flump app_user_id is the only candidate: aliases never widen it.
    expect(plan(event({ aliases: ["user_other"] }))).toMatchObject({ userIds: [USER] });
  });

  it("EXPIRATION ends the subscription as expired", () => {
    expect(plan(event({ type: "EXPIRATION" }))).toMatchObject({
      kind: "end",
      endedReason: "expired",
    });
  });

  it("a lifetime purchase grants lifetime with no end, and only a refund ends it", () => {
    const lifetime = { product_id: "flump_plus_lifetime", expiration_at_ms: null };
    expect(plan(event({ ...lifetime, type: "NON_RENEWING_PURCHASE" }))).toEqual({
      kind: "activate",
      userIds: [USER],
      source: "app_store",
      plan: "lifetime",
      providerRef: "1000000001",
      periodEnd: null,
      purchasedAt: null,
    });
    expect(
      plan(event({ ...lifetime, type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT" })),
    ).toMatchObject({ kind: "end", plan: "lifetime", periodEnd: null, endedReason: "refunded" });
    expect(plan(event({ ...lifetime, type: "EXPIRATION" }))).toEqual({
      kind: "ignore",
      reason: "lifetime_unchanged",
    });
  });

  it("a non-renewing purchase of a subscription product grants nothing", () => {
    expect(plan(event({ type: "NON_RENEWING_PURCHASE" }))).toEqual({
      kind: "ignore",
      reason: "unrecognised_product",
    });
  });

  it("ignores anonymous users, unknown products, a missing transaction and a missing expiry", () => {
    expect(plan(event({ app_user_id: "$RCAnonymousID:abc" }))).toEqual({
      kind: "ignore",
      reason: "anonymous_user",
    });
    expect(plan(event({ product_id: "other_app_pro" }))).toEqual({
      kind: "ignore",
      reason: "unrecognised_product",
    });
    expect(plan(event({ original_transaction_id: null, transaction_id: null }))).toEqual({
      kind: "ignore",
      reason: "missing_transaction",
    });
    expect(plan(event({ expiration_at_ms: null }))).toEqual({
      kind: "ignore",
      reason: "missing_expiration",
    });
  });

  it("falls back to transaction_id when original_transaction_id is missing", () => {
    expect(plan(event({ original_transaction_id: null }))).toMatchObject({
      providerRef: "1000000009",
    });
  });

  it.each(["PRODUCT_CHANGE", "SUBSCRIPTION_PAUSED", "TEST", "TEMPORARY_ENTITLEMENT_GRANT"])(
    "%s changes nothing",
    (type) => {
      expect(plan(event({ type }))).toEqual({
        kind: "ignore",
        reason: "unhandled_type",
      });
    },
  );

  it("TRANSFER moves only the event's store, both when it names none, nothing for other stores", () => {
    const transfer = { type: "TRANSFER", transferred_from: ["user_old"], transferred_to: [USER] };
    expect(plan(event({ ...transfer, store: "PLAY_STORE" }))).toMatchObject({ sources: ["play"] });
    expect(plan(event({ ...transfer, store: null }))).toMatchObject({
      sources: ["app_store", "play"],
    });
    expect(plan(event({ ...transfer, store: "STRIPE" }))).toEqual({
      kind: "ignore",
      reason: "unhandled_store",
    });
  });

  it("TRANSFER moves grants from the named users to the one target, never from anonymous ids", () => {
    expect(
      plan(
        event({
          type: "TRANSFER",
          transferred_from: ["user_old", "$RCAnonymousID:x", "user_old"],
          transferred_to: [USER],
        }),
      ),
    ).toEqual({
      kind: "transfer",
      fromUserIds: ["user_old"],
      toUserId: USER,
      sources: ["app_store"],
    });
    expect(
      plan(
        event({ type: "TRANSFER", transferred_from: ["$RCAnonymousID:x"], transferred_to: [USER] }),
      ),
    ).toEqual({ kind: "ignore", reason: "transfer_from_anonymous" });
    expect(
      plan(event({ type: "TRANSFER", transferred_from: ["user_old"], transferred_to: ["a", "b"] })),
    ).toEqual({ kind: "ignore", reason: "transfer_target_unclear" });
    expect(
      plan(
        event({
          type: "TRANSFER",
          transferred_from: ["user_old"],
          transferred_to: ["$RCAnonymousID:y"],
        }),
      ),
    ).toEqual({ kind: "ignore", reason: "transfer_target_unclear" });
  });
});
