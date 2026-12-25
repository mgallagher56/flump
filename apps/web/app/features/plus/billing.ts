/**
 * The billing writes: open Stripe Checkout for a plan, Stripe's page that confirms a move from a
 * plan for one to a plan for two, or the Stripe customer portal.
 */
const BILLING_INTENTS = ["checkout", "change-to-two", "portal"] as const;
export type BillingIntent = (typeof BILLING_INTENTS)[number];

/** Whether a posted value names a billing write. */
export const isBillingIntent = (value: unknown): value is BillingIntent =>
  (BILLING_INTENTS as ReadonlyArray<unknown>).includes(value);

/**
 * The one Stripe host each billing write may send the browser to: Checkout for a plan, the
 * customer portal for managing it (moving to a plan for two is one of its pages). Any other address from the backend is refused.
 */
const STRIPE_HOST: Readonly<Record<BillingIntent, string>> = {
  checkout: "checkout.stripe.com",
  "change-to-two": "billing.stripe.com",
  portal: "billing.stripe.com",
};

/** Whether `url` is an https page on the Stripe host for `intent`. False for anything unparsable. */
export function isStripePage(intent: BillingIntent, url: string): boolean {
  if (!URL.canParse(url)) {
    return false;
  }
  const parsed = new URL(url);
  return parsed.protocol === "https:" && parsed.hostname === STRIPE_HOST[intent];
}

/** Why a billing write did not give a page to go to. */
export type BillingOutcome = "already_plus" | "plus_confirming" | "no_customer" | "failed";

/**
 * What the billing action answers: the Stripe page to send the browser to, or why there is none.
 * Never a backend message, a token or a code beyond these.
 */
export type BillingActionData =
  | { ok: true; intent: BillingIntent; url: string }
  | { ok: false; intent: BillingIntent; outcome: BillingOutcome };
