import { createHash, timingSafeEqual } from "node:crypto";
import type { BillingPlan, EntitlementSource, PlanPeople } from "@flump/api-contract";
import { z } from "zod";
import { plusProduct } from "./plus-products";
import type { PlusProduct } from "./plus-products";

/** RevenueCat's prefix for an app user id made before `Purchases.logIn`: never a Flump user. */
const REVENUECAT_ANONYMOUS_PREFIX = "$RCAnonymousID";

/** Longest `provider_ref` and user id the columns hold. */
const MAX_REF_LENGTH = 255;

/** Most fallback ids (`original_app_user_id` and `aliases`) tried for an anonymous app user id. */
const MAX_FALLBACK_USER_IDS = 10;

type StoreSource = Extract<EntitlementSource, "app_store" | "play">;

/** The grant source for a RevenueCat `store`, or null for a store Flump does not sell through. */
function sourceForStore(store: string | null | undefined): StoreSource | null {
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
  original_app_user_id: OptionalString,
  aliases: z.array(z.string()).nullish(),
  product_id: OptionalString,
  store: OptionalString,
  environment: OptionalString,
  expiration_at_ms: OptionalMs,
  purchased_at_ms: OptionalMs,
  event_timestamp_ms: OptionalMs,
  original_transaction_id: OptionalString,
  transaction_id: OptionalString,
  cancel_reason: OptionalString,
  transferred_from: z.array(z.string()).nullish(),
  transferred_to: z.array(z.string()).nullish(),
});
export type RevenueCatEvent = z.infer<typeof RevenueCatEvent>;

export const RevenueCatWebhookBody = z.looseObject({ event: RevenueCatEvent });

interface GrantTarget {
  /**
   * The Flump user ids to try, in order: the service writes to the first known, not erased one.
   * Only `app_user_id` when it is a Flump id; for an anonymous one, `original_app_user_id` and the
   * `aliases` that are not anonymous.
   */
  userIds: Array<string>;
  source: StoreSource;
  plan: BillingPlan;
  /** How many people the product covers. */
  people: PlanPeople;
  providerRef: string;
  /**
   * When the store transaction behind this event was bought. Apple keeps one
   * `original_transaction_id` when the person moves to another product or subscribes again in the
   * same group, so this says which purchase an event is about, and so which of two is newer.
   */
  purchasedAt: Date | null;
  /** When RevenueCat made the event: puts a refund and its reversal, and two owners, in order. */
  generatedAt: Date | null;
  /** Whether the event itself names a Flump user, not only an alias of an anonymous id. */
  namesOwner: boolean;
}

export type RevenueCatAction =
  | { kind: "ignore"; reason: string }
  | (GrantTarget & {
      kind: "activate";
      periodEnd: Date;
    })
  | (GrantTarget & {
      kind: "end";
      /** Expiry: `expiration_at_ms`. Refund: when its event was made, or null for "now". */
      periodEnd: Date | null;
      endedReason: "refunded" | "expired";
    })
  | (GrantTarget & {
      kind: "restore";
      /** A refund was reversed: the grant is active again until here. */
      periodEnd: Date;
    })
  | {
      kind: "transfer";
      fromUserIds: Array<string>;
      toUserId: string;
      /** The store grants that move: the event's store, or both when it names none. */
      sources: Array<StoreSource>;
      generatedAt: Date | null;
    };

export interface RevenueCatPlanOptions {
  /** Whether `SANDBOX` events grant Plus to anybody (`revenueCatAllowsSandbox`). */
  allowSandbox: boolean;
  /** The Flump users whose `SANDBOX` events count all the same (`revenueCatSandboxUserIds`). */
  sandboxUserIds: ReadonlySet<string>;
}

/** The webhook's shared secret, or null when it is unset or blank (the route then answers 503). */
export function revenueCatWebhookAuth(env: Record<string, string | undefined>): string | null {
  // The shared secret RevenueCat sends, as configured, in the webhook's `Authorization` header.
  const value = env.REVENUECAT_WEBHOOK_AUTH?.trim() ?? "";
  return value.length > 0 ? value : null;
}

/**
 * Whether sandbox (test purchase) events may grant Plus: only when `REVENUECAT_ALLOW_SANDBOX` is
 * exactly `true`. On in staging; off in production at live launch, where a sandbox event is
 * recorded and ignored so nobody gets Plus from a free test purchase.
 */
export function revenueCatAllowsSandbox(env: Record<string, string | undefined>): boolean {
  return env.REVENUECAT_ALLOW_SANDBOX === "true";
}

/**
 * The Flump user ids whose sandbox purchases count while everybody else's are ignored, from the
 * comma-separated `REVENUECAT_SANDBOX_USER_IDS`: the accounts given to the app stores' reviewers,
 * who buy with a test card against the live backend and turn an app down if Plus does not start.
 * Unset: nobody. An anonymous RevenueCat id never counts.
 */
export function revenueCatSandboxUserIds(
  env: Record<string, string | undefined>,
): ReadonlySet<string> {
  return new Set(
    (env.REVENUECAT_SANDBOX_USER_IDS ?? "")
      .split(",")
      .map(ownUserIdFrom)
      .filter((id) => id !== null),
  );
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
export function ownUserIdFrom(appUserId: string | null | undefined): string | null {
  const id = appUserId?.trim() ?? "";
  if (id.length === 0 || id.length > MAX_REF_LENGTH || id.startsWith(REVENUECAT_ANONYMOUS_PREFIX)) {
    return null;
  }
  return id;
}

/**
 * What a store product id sells, or null for any other product. The ids are the same names as
 * the Stripe price lookup keys. Google Play reports a subscription as `<product id>:<base plan id>`;
 * only the part before `:` counts.
 */
export function productFor(productId: string | null | undefined): PlusProduct | null {
  return plusProduct((productId ?? "").split(":")[0]?.trim());
}

const ignore = (reason: string): RevenueCatAction => ({ kind: "ignore", reason });

const dateFromMs = (ms: number | null | undefined): Date | null =>
  typeof ms === "number" ? new Date(ms) : null;

/**
 * The Flump user ids an event may belong to. A Flump `app_user_id` is the only one. An anonymous
 * one (a purchase before `Purchases.logIn` finished) falls back to `original_app_user_id` and the
 * `aliases`: RevenueCat aliases the anonymous id to the Flump id once the app logs in.
 */
function candidateUserIds(event: RevenueCatEvent): Array<string> {
  const primary = ownUserIdFrom(event.app_user_id);
  if (primary) {
    return [primary];
  }
  const fallbacks = [event.original_app_user_id, ...(event.aliases ?? [])].flatMap((id) => {
    const flumpId = ownUserIdFrom(id);
    return flumpId ? [flumpId] : [];
  });
  return [...new Set(fallbacks)].slice(0, MAX_FALLBACK_USER_IDS);
}

/**
 * Decides what one RevenueCat event does to `entitlement_grants`. Pure: the service checks that
 * the user is a known Flump user and not erased, and writes the grant.
 *
 * - `INITIAL_PURCHASE`, `RENEWAL`, `UNCANCELLATION`, `SUBSCRIPTION_EXTENDED`, `BILLING_ISSUE` and a
 *   `CANCELLATION` that is not a refund keep a monthly or annual grant active until
 *   `expiration_at_ms`.
 * - `CANCELLATION` with `cancel_reason` `CUSTOMER_SUPPORT` is a refund: it ends the grant.
 *   Only an event of a later purchase reactivates it (Apple keeps the `original_transaction_id`
 *   when the person subscribes again in the same group); a stale event of the refunded purchase
 *   never does.
 * - `REFUND_REVERSED` restores a refunded grant until `expiration_at_ms`, and outranks the refund
 *   it reversed when that arrives after it.
 * - `EXPIRATION` ends the grant.
 * - `TRANSFER` moves the `transferred_from` users' grants of the event's store to the
 *   `transferred_to` user.
 * - `PRODUCT_CHANGE` (the next `RENEWAL` carries the new product), `SUBSCRIPTION_PAUSED` (access
 *   stays until the `EXPIRATION` that starts the pause), `NON_RENEWING_PURCHASE` (Plus is sold only as
 *   a subscription), `TEST` and every other type change nothing.
 *
 * Only App Store, Mac App Store and Play Store purchases count; RevenueCat's own Stripe, Amazon,
 * web billing and promotional grants are ignored (web Plus comes from Flump's own Stripe webhook).
 * `SANDBOX` events (test purchases, which cost nothing) count only when `allowSandbox` is set
 * (`REVENUECAT_ALLOW_SANDBOX`) or, one user at a time, for the store reviewers' accounts in
 * `sandboxUserIds`; otherwise they are ignored.
 */
export function planRevenueCatEvent(
  event: RevenueCatEvent,
  options: RevenueCatPlanOptions,
): RevenueCatAction {
  const testPurchase = event.environment === "SANDBOX" && !options.allowSandbox;
  if (testPurchase && options.sandboxUserIds.size === 0) {
    return ignore("sandbox_not_allowed");
  }
  const action = planEvent(event);
  if (action.kind === "ignore") {
    return action;
  }
  // A transfer may come without its environment. One that touches a reviewer's account may be
  // moving a free test plan, so it is held to the list too.
  const maybeTestTransfer =
    action.kind === "transfer" &&
    !options.allowSandbox &&
    event.environment !== "PRODUCTION" &&
    [action.toUserId, ...action.fromUserIds].some((id) => options.sandboxUserIds.has(id));
  return testPurchase || maybeTestTransfer
    ? forSandboxUsers(action, options.sandboxUserIds)
    : action;
}

/**
 * A sandbox action held to the listed users, so a free test purchase never reaches anybody else's
 * grants: a purchase only for a listed account, a transfer only when every account in it is listed.
 */
function forSandboxUsers(
  action: Exclude<RevenueCatAction, { kind: "ignore" }>,
  listed: ReadonlySet<string>,
): RevenueCatAction {
  if (action.kind === "transfer") {
    return [action.toUserId, ...action.fromUserIds].every((id) => listed.has(id))
      ? action
      : ignore("sandbox_not_allowed");
  }
  const userIds = action.userIds.filter((id) => listed.has(id));
  return userIds.length > 0 ? { ...action, userIds } : ignore("sandbox_not_allowed");
}

function planEvent(event: RevenueCatEvent): RevenueCatAction {
  if (event.type === "TRANSFER") {
    return planTransfer(event);
  }
  const isRefund = event.type === "CANCELLATION" && event.cancel_reason === REFUND_CANCEL_REASON;
  const isRefundReversed = event.type === "REFUND_REVERSED";
  if (
    !ACTIVE_SUBSCRIPTION_EVENTS.has(event.type) &&
    event.type !== "EXPIRATION" &&
    !isRefundReversed
  ) {
    return ignore("unhandled_type");
  }

  const source = sourceForStore(event.store);
  if (!source) {
    return ignore("unhandled_store");
  }
  const userIds = candidateUserIds(event);
  if (userIds.length === 0) {
    return ignore("anonymous_user");
  }
  const product = productFor(event.product_id);
  if (!product) {
    return ignore("unrecognised_product");
  }
  const providerRef = (event.original_transaction_id ?? event.transaction_id ?? "").trim();
  if (providerRef.length === 0 || providerRef.length > MAX_REF_LENGTH) {
    return ignore("missing_transaction");
  }
  const purchasedAt = dateFromMs(event.purchased_at_ms);
  const generatedAt = dateFromMs(event.event_timestamp_ms);
  const namesOwner = ownUserIdFrom(event.app_user_id) !== null;
  const target: GrantTarget = {
    userIds,
    source,
    ...product,
    providerRef,
    purchasedAt,
    generatedAt,
    namesOwner,
  };
  const expiresAt = dateFromMs(event.expiration_at_ms);

  if (isRefund) {
    return {
      ...target,
      kind: "end",
      periodEnd: generatedAt,
      endedReason: "refunded",
    };
  }
  if (event.type === "EXPIRATION") {
    return { ...target, kind: "end", periodEnd: expiresAt, endedReason: "expired" };
  }
  if (!expiresAt) {
    return ignore("missing_expiration");
  }
  if (isRefundReversed) {
    return { ...target, kind: "restore", periodEnd: expiresAt };
  }
  return { ...target, kind: "activate", periodEnd: expiresAt };
}

/**
 * A `TRANSFER` names no transaction: RevenueCat moves every purchase of the store account that
 * restored (one Apple ID or Google account) from the old app user ids to the new one. Flump's
 * grants for the old users in that store are exactly the purchases RevenueCat saw on their
 * customers, so the grants of the event's store move; grants from the other store stay. With no
 * store named (RevenueCat's TRANSFER events carry one), both stores' grants move rather than leave
 * the person who restored without the Plus they paid for.
 */
function planTransfer(event: RevenueCatEvent): RevenueCatAction {
  let sources: Array<StoreSource> = ["app_store", "play"];
  if (event.store) {
    const source = sourceForStore(event.store);
    if (!source) {
      return ignore("unhandled_store");
    }
    sources = [source];
  }
  const to = (event.transferred_to ?? []).map(ownUserIdFrom).filter((id) => id !== null);
  const from = (event.transferred_from ?? [])
    .map(ownUserIdFrom)
    .filter((id): id is string => id !== null && !to.includes(id));
  const toUserId = to[0];
  if (to.length !== 1 || !toUserId) {
    return ignore("transfer_target_unclear");
  }
  if (from.length === 0) {
    return ignore("transfer_from_anonymous");
  }
  return {
    kind: "transfer",
    fromUserIds: [...new Set(from)],
    toUserId,
    sources,
    generatedAt: dateFromMs(event.event_timestamp_ms),
  };
}
