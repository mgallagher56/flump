import { z } from "zod";
import { IsoDateTime } from "../primitives.js";

/** Where a Flump Plus entitlement came from. */
export const ENTITLEMENT_SOURCES = ["stripe", "app_store", "play", "manual"] as const;
export const EntitlementSource = z.enum(ENTITLEMENT_SOURCES);
export type EntitlementSource = z.infer<typeof EntitlementSource>;

/** Plans sold through Stripe Checkout. */
export const BILLING_PLANS = ["monthly", "annual", "lifetime"] as const;
export const BillingPlan = z.enum(BILLING_PLANS);
export type BillingPlan = z.infer<typeof BillingPlan>;

/** All stored grant plan kinds (including manual owner grants). */
export const ENTITLEMENT_PLANS = ["monthly", "annual", "lifetime", "manual"] as const;
export const EntitlementPlan = z.enum(ENTITLEMENT_PLANS);
export type EntitlementPlan = z.infer<typeof EntitlementPlan>;

/** Stored lifecycle status of an entitlement grant. */
export const ENTITLEMENT_STATUSES = ["active", "ended"] as const;
export const EntitlementStatus = z.enum(ENTITLEMENT_STATUSES);
export type EntitlementStatus = z.infer<typeof EntitlementStatus>;

/** Largest Stripe webhook payload accepted by POST /webhooks/stripe (256 KiB). */
export const STRIPE_WEBHOOK_MAX_BYTES = 256 * 1024;

/** Largest RevenueCat webhook payload accepted by POST /webhooks/revenuecat (256 KiB). */
export const REVENUECAT_WEBHOOK_MAX_BYTES = 256 * 1024;

/** GET /v1/me/entitlements: truthful Plus status for the signed-in caller. */
export const EntitlementsResponse = z.strictObject({
  plus: z.boolean(),
  until: IsoDateTime.nullable(),
  source: EntitlementSource.nullable(),
});
export type EntitlementsResponse = z.infer<typeof EntitlementsResponse>;

/** POST /v1/billing/checkout request body. */
export const CreateCheckoutRequest = z.strictObject({
  plan: BillingPlan,
});
export type CreateCheckoutRequest = z.infer<typeof CreateCheckoutRequest>;

/** POST /v1/billing/portal request body (empty strict object). */
export const CreatePortalRequest = z.strictObject({});
export type CreatePortalRequest = z.infer<typeof CreatePortalRequest>;

/** POST /v1/billing/checkout and POST /v1/billing/portal response body. */
export const BillingSessionUrlResponse = z.strictObject({
  url: z.string().url(),
});
export type BillingSessionUrlResponse = z.infer<typeof BillingSessionUrlResponse>;

/** POST /v1/webhooks/stripe response body. */
export const StripeWebhookResponse = z.strictObject({
  received: z.literal(true),
});
export type StripeWebhookResponse = z.infer<typeof StripeWebhookResponse>;

/** POST /v1/webhooks/revenuecat response body. */
export const RevenueCatWebhookResponse = z.strictObject({
  received: z.literal(true),
});
export type RevenueCatWebhookResponse = z.infer<typeof RevenueCatWebhookResponse>;

/** POST /v1/beta/admin/plus request body (strict: only `enabled`; user id comes from auth). */
export const SetAdminPlusRequest = z.strictObject({
  enabled: z.boolean(),
});
export type SetAdminPlusRequest = z.infer<typeof SetAdminPlusRequest>;

/**
 * GET and POST /v1/beta/admin/plus response: `enabled` says whether the caller's own manual admin
 * grant exists (the switch state), apart from which grant `entitlements` reports as the source.
 */
export const AdminPlusResponse = z.strictObject({
  enabled: z.boolean(),
  entitlements: EntitlementsResponse,
});
export type AdminPlusResponse = z.infer<typeof AdminPlusResponse>;
