/** The two billing writes: open Stripe Checkout for a plan, or the Stripe customer portal. */
export type BillingIntent = "checkout" | "portal";

/**
 * The one Stripe host each billing write may send the browser to: Checkout for a plan, the
 * customer portal for managing it. Any other address from the backend is refused.
 */
const STRIPE_HOST: Readonly<Record<BillingIntent, string>> = {
  checkout: "checkout.stripe.com",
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
export type BillingOutcome = "already_plus" | "no_customer" | "failed";

/**
 * What the billing action answers: the Stripe page to send the browser to, or why there is none.
 * Never a backend message, a token or a code beyond these.
 */
export type BillingActionData =
  | { ok: true; intent: BillingIntent; url: string }
  | { ok: false; intent: BillingIntent; outcome: BillingOutcome };
