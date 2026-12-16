import { ServiceUnavailableException } from "@nestjs/common";

export type BillingEnv = Record<string, string | undefined>;

/** The three Stripe configuration variables. All three must be present for billing to be enabled. */
export const BILLING_ENV_VARS = [
  "STRIPE_SECRET_KEY",
  "STRIPE_WEBHOOK_SECRET",
  "STRIPE_PORTAL_CONFIG_ID",
] as const;

export const STRIPE_RESTRICTED_KEY_PATTERN = /^rk_(?:test|live)_\S+$/;
export const STRIPE_WEBHOOK_SIGNING_KEY_PATTERN = /^whsec_\S+$/;
export const STRIPE_PORTAL_CONFIG_ID_PATTERN = /^bpc_\S+$/;

const DEV_WEB_ORIGIN = "http://localhost:5173";

const isBlank = (value: string | undefined): boolean => (value?.trim() ?? "") === "";

const isProdLike = (env: BillingEnv): boolean =>
  env.NODE_ENV?.trim() === "production" || !isBlank(env.RAILWAY_ENVIRONMENT);

/** Names of the billing variables that are unset or blank. */
export function missingBillingVariables(env: BillingEnv): Array<(typeof BILLING_ENV_VARS)[number]> {
  return BILLING_ENV_VARS.filter((name) => isBlank(env[name]));
}

/** True only when all three Stripe billing variables are present (non-blank). */
export function isBillingConfigured(env: BillingEnv): boolean {
  return missingBillingVariables(env).length === 0;
}

/** True when at least one billing variable is set, but not all three. */
export function isBillingPartiallyConfigured(env: BillingEnv): boolean {
  const missing = missingBillingVariables(env).length;
  return missing > 0 && missing < BILLING_ENV_VARS.length;
}

/**
 * Bare `http(s)` origin for Checkout and Portal redirect URLs, read from `WEB_ORIGIN`. Falls back
 * to the local Vite origin outside production/Railway; returns null in production/Railway when
 * unset or invalid.
 */
export function resolveBillingWebOrigin(env: BillingEnv): string | null {
  const raw = env.WEB_ORIGIN?.trim().replace(/\/+$/, "");
  if (raw && /^https?:\/\/[^/\s?#]+$/i.test(raw)) {
    return raw;
  }
  return isProdLike(env) ? null : DEV_WEB_ORIGIN;
}

/** Standard 503 error returned by all billing endpoints and webhook when Stripe is not configured. */
export const billingUnavailableException = () =>
  new ServiceUnavailableException({
    code: "billing_unavailable",
    message: "Billing is not available right now.",
  });
