import { createHash, timingSafeEqual } from "node:crypto";
import type { BillingPlan, EntitlementSource } from "@flump/api-contract";
import { z } from "zod";

/** RevenueCat's prefix for an app user id made before `Purchases.logIn`: never a Flump user. */
const REVENUECAT_ANONYMOUS_PREFIX = "$RCAnonymousID";

/** Longest `provider_ref` and user id the columns hold. */
const MAX_REF_LENGTH = 255;

/** The grant source for a RevenueCat `store`, or null for a store Flump does not sell through. */
function sourceForStore(
  store: string | null | undefined,
): Extract<EntitlementSource, "app_store" | "play"> | null {
  switch (store) {
    case "APP_STORE":
    case "MAC_APP_STORE":
      return "app_store";
    case "PLAY_STORE":
      return "play";
    default:
      return null;
  }
}

/**
 * `cancel_reason` RevenueCat sets on a `CANCELLATION` for a refund: Apple support refunded the
 * customer, a Play purchase was refunded, or a one-off purchase was refunded.
 */
const REFUND_CANCEL_REASON = "CUSTOMER_SUPPORT";

/** Events that keep (or start) access until `expiration_at_ms`. */
const ACTIVE_SUBSCRIPTION_EVENTS: ReadonlySet<string> = new Set([
  "INITIAL_PURCHASE",
  "RENEWAL",
  "UNCANCELLATION",
  "SUBSCRIPTION_EXTENDED",
  // Billing retry or grace period: access stays until expiration_at_ms, as Stripe's past_due does.
  "BILLING_ISSUE",
  // Auto-renew turned off (not a refund): access stays until expiration_at_ms.
  "CANCELLATION",
]);

const OptionalString = z.string().nullish();
const OptionalMs = z.number().finite().nullish();

/** The fields of a RevenueCat webhook event that Flump reads; unknown fields are kept and ignored. */
export const RevenueCatEvent = z.looseObject({
  id: z.string().trim().min(1).max(200),
  type: z.string().trim().min(1).max(64),
  app_user_id: OptionalString,
  product_id: OptionalString,
  store: OptionalString,
  environment: OptionalString,
  expiration_at_ms: OptionalMs,
  original_transaction_id: OptionalString,
  transaction_id: OptionalString,
  cancel_reason: OptionalString,
  transferred_from: z.array(z.string()).nullish(),
  transferred_to: z.array(z.string()).nullish(),
});
export type RevenueCatEvent = z.infer<typeof RevenueCatEvent>;

export const RevenueCatWebhookBody = z.looseObject({ event: RevenueCatEvent });

export type RevenueCatAction =
  | { kind: "ignore"; reason: string }
  | {
      kind: "activate";
      userId: string;
      source: EntitlementSource;
      plan: BillingPlan;
      providerRef: string;
      /** Null only for lifetime. */
      periodEnd: Date | null;
    }
  | {
      kind: "end";
      userId: string;
      source: EntitlementSource;
      plan: BillingPlan;
      providerRef: string;
      periodEnd: Date | null;
      endedReason: "refunded" | "expired";
    }
  | { kind: "transfer"; fromUserIds: Array<string>; toUserId: string };

/** The webhook's shared secret, or null when it is unset or blank (the route then answers 503). */
export function revenueCatWebhookAuth(env: Record<string, string | undefined>): string | null {
  // The shared secret RevenueCat sends, as configured, in the webhook's `Authorization` header.
  const value = env.REVENUECAT_WEBHOOK_AUTH?.trim() ?? "";
  return value.length > 0 ? value : null;
}

const digest = (value: string): Buffer => createHash("sha256").update(value, "utf8").digest();

/**
 * Constant-time comparison of the `Authorization` header with the configured secret. Both sides
 * are hashed first so neither the length nor the content leaks through timing.
 */
export function revenueCatAuthMatches(header: unknown, secret: string): boolean {
  if (typeof header !== "string") {
    return false;
  }
  return timingSafeEqual(digest(header.trim()), digest(secret));
}

/** A Flump user id from RevenueCat, or null for a missing, anonymous or oversized id. */
export function flumpUserIdFrom(appUserId: string | null | undefined): string | null {
  const id = appUserId?.trim() ?? "";
  if (id.length === 0 || id.length > MAX_REF_LENGTH || id.startsWith(REVENUECAT_ANONYMOUS_PREFIX)) {
    return null;
  }
  return id;
}

/**
 * The plan a store product id sells, or null for any other product. The ids are the same names as
 * the Stripe price lookup keys. Google Play reports a subscription as `<product id>:<base plan id>`;
 * only the part before `:` counts.
 */
export function planForProduct(productId: string | null | undefined): BillingPlan | null {
  switch ((productId ?? "").split(":")[0]?.trim()) {
    case "flump_plus_monthly":
      return "monthly";
    case "flump_plus_annual":
      return "annual";
    case "flump_plus_lifetime":
      return "lifetime";
    default:
      return null;
  }
}

const ignore = (reason: string): RevenueCatAction => ({ kind: "ignore", reason });

/**
 * Decides what one RevenueCat event does to `entitlement_grants`. Pure: the service checks that
 * the user is a known Flump user and not erased, and writes the grant.
 *
 * - `INITIAL_PURCHASE`, `RENEWAL`, `UNCANCELLATION`, `SUBSCRIPTION_EXTENDED`, `BILLING_ISSUE` and a
 *   `CANCELLATION` that is not a refund keep a monthly or annual grant active until
 *   `expiration_at_ms`.
 * - `NON_RENEWING_PURCHASE` of the lifetime product grants lifetime (no end).
 * - `CANCELLATION` with `cancel_reason` `CUSTOMER_SUPPORT` is a refund: it ends the grant, lifetime
 *   included, and the grant is never reactivated.
 * - `EXPIRATION` ends the grant.
 * - `TRANSFER` moves the store grants of the `transferred_from` users to the `transferred_to` user.
 * - `PRODUCT_CHANGE` (the next `RENEWAL` carries the new product), `SUBSCRIPTION_PAUSED` (access
 *   stays until the `EXPIRATION` that starts the pause), `TEST` and every other type change nothing.
 *
 * Only App Store, Mac App Store and Play Store purchases count; RevenueCat's own Stripe, Amazon,
 * web billing and promotional grants are ignored (web Plus comes from Flump's own Stripe webhook).
 * Sandbox events count like production ones: Apple's reviewers buy with sandbox accounts against
 * the production app, and sandbox subscriptions end within hours.
 */
export function planRevenueCatEvent(event: RevenueCatEvent): RevenueCatAction {
  if (event.type === "TRANSFER") {
    return planTransfer(event);
  }
  const isRefund = event.type === "CANCELLATION" && event.cancel_reason === REFUND_CANCEL_REASON;
  const isLifetimePurchase = event.type === "NON_RENEWING_PURCHASE";
  if (
    !ACTIVE_SUBSCRIPTION_EVENTS.has(event.type) &&
    event.type !== "EXPIRATION" &&
    !isLifetimePurchase
  ) {
    return ignore("unhandled_type");
  }

  const source = sourceForStore(event.store);
  if (!source) {
    return ignore("unhandled_store");
  }
  const userId = flumpUserIdFrom(event.app_user_id);
  if (!userId) {
    return ignore("anonymous_user");
  }
  const plan = planForProduct(event.product_id);
  if (!plan) {
    return ignore("unrecognised_product");
  }
  const providerRef = (event.original_transaction_id ?? event.transaction_id ?? "").trim();
  if (providerRef.length === 0 || providerRef.length > MAX_REF_LENGTH) {
    return ignore("missing_transaction");
  }
  const expiresAt =
    typeof event.expiration_at_ms === "number" ? new Date(event.expiration_at_ms) : null;

  if (plan === "lifetime") {
    if (isRefund) {
      return {
        kind: "end",
        userId,
        source,
        plan,
        providerRef,
        periodEnd: null,
        endedReason: "refunded",
      };
    }
    // A lifetime purchase ends only by refund; any other event for it changes nothing.
    return isLifetimePurchase
      ? { kind: "activate", userId, source, plan, providerRef, periodEnd: null }
      : ignore("lifetime_unchanged");
  }

  if (isLifetimePurchase) {
    return ignore("unrecognised_product");
  }
  if (isRefund || event.type === "EXPIRATION") {
    return {
      kind: "end",
      userId,
      source,
      plan,
      providerRef,
      periodEnd: expiresAt,
      endedReason: isRefund ? "refunded" : "expired",
    };
  }
  if (!expiresAt) {
    return ignore("missing_expiration");
  }
  return { kind: "activate", userId, source, plan, providerRef, periodEnd: expiresAt };
}

function planTransfer(event: RevenueCatEvent): RevenueCatAction {
  const to = (event.transferred_to ?? []).map(flumpUserIdFrom).filter((id) => id !== null);
  const from = (event.transferred_from ?? [])
    .map(flumpUserIdFrom)
    .filter((id): id is string => id !== null && !to.includes(id));
  const toUserId = to[0];
  if (to.length !== 1 || !toUserId) {
    return ignore("transfer_target_unclear");
  }
  if (from.length === 0) {
    return ignore("transfer_from_anonymous");
  }
  return { kind: "transfer", fromUserIds: [...new Set(from)], toUserId };
}
