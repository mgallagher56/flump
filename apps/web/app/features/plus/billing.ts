/** The two billing writes: open Stripe Checkout for a plan, or the Stripe customer portal. */
export type BillingIntent = "checkout" | "portal";

/** Why a billing write did not give a page to go to. */
export type BillingOutcome = "already_plus" | "no_customer" | "failed";

/**
 * What the billing action answers: the Stripe page to send the browser to, or why there is none.
 * Never a backend message, a token or a code beyond these.
 */
export type BillingActionData =
  | { ok: true; intent: BillingIntent; url: string }
  | { ok: false; intent: BillingIntent; outcome: BillingOutcome };
