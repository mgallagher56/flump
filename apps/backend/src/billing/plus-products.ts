import type { BillingPlan, PlanPeople } from "@flump/api-contract";
import { PRODUCT } from "@flump/product";
import type { BillingSubscription } from "./stripe.client";

/** What a Flump Plus product sells: how often it is paid, and for how many people. */
export interface PlusProduct {
  plan: BillingPlan;
  people: PlanPeople;
}

const PRICE = PRODUCT.paidPlan.priceKey;

/**
 * Every Flump Plus product Flump sells. The key is the Stripe price's lookup key and the store
 * product id, the same name in both.
 */
const PLUS_PRODUCTS: ReadonlyMap<string, PlusProduct> = new Map([
  [`${PRICE}_monthly`, { plan: "monthly", people: 1 }],
  [`${PRICE}_annual`, { plan: "annual", people: 1 }],
  [`${PRICE}_two_monthly`, { plan: "monthly", people: 2 }],
  [`${PRICE}_two_annual`, { plan: "annual", people: 2 }],
]);

/** The product with this id, or null for anything Flump does not sell. */
export function plusProduct(id: string | null | undefined): PlusProduct | null {
  return PLUS_PRODUCTS.get(id ?? "") ?? null;
}

export function subscriptionProduct(sub: BillingSubscription): PlusProduct | null {
  for (const item of sub.items?.data ?? []) {
    const product = plusProduct(item.price?.lookup_key);
    if (product) {
      return product;
    }
  }
  return null;
}

/** The Stripe lookup key of the price for a plan. */
export function plusLookupKey(plan: BillingPlan, people: PlanPeople): string {
  return people === 2 ? `${PRICE}_two_${plan}` : `${PRICE}_${plan}`;
}

/** The caller's ($1) live plan for one paid through Stripe: the one that can move to two. */
export const SINGLE_STRIPE_PLAN_SQL = `SELECT "plan", "provider_ref" FROM "entitlement_grants"
  WHERE "user_id" = $1 AND "source" = 'stripe' AND "status" = 'active'
    AND "people" = 1 AND "current_period_end" > now()
  ORDER BY "current_period_end" DESC LIMIT 1`;

/**
 * The plans for two a plan for one can move to. A year's plan moves only to the year for two: a
 * move to monthly waits for the end of the year paid for, so the second person would get nothing
 * until then.
 */
export function plansForTwoFrom(plan: BillingPlan): Array<BillingPlan> {
  return plan === "annual" ? ["annual"] : ["monthly", "annual"];
}
