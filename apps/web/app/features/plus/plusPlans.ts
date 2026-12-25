import { BILLING_PLANS } from "@flump/api-contract";
import type { BillingPlan } from "@flump/api-contract";
import { BUSINESS_DETAILS, FREE_PLAN_LIMITS, formatPrice } from "@flump/business-details";
import { PLAN_ACTION } from "@flump/copy/plan";

/**
 * Flump Plus prices and the free plan's limits in the web app. The prices come from
 * `@flump/business-details`, their one home, which the marketing pricing page reads too; Stripe
 * charges the same figures. The signed key terms (plusKeyTerms.ts) quote them, and a test holds the two
 * together.
 */

/** The option names, in the order the Plus page lists them. */
export const PLUS_PLAN_OPTIONS: ReadonlyArray<{ plan: BillingPlan; label: string }> = [
  { plan: "monthly", label: PLAN_ACTION.plans.monthly.label },
  { plan: "annual", label: PLAN_ACTION.plans.annual.label },
];

/** Invoices someone on Flump (the free plan) can issue each calendar month. */
export const FREE_INVOICES_PER_MONTH = FREE_PLAN_LIMITS.invoicesPerMonth;

/** Receipts someone on Flump (the free plan) can attach each tax year. */
export const FREE_RECEIPTS_PER_TAX_YEAR = FREE_PLAN_LIMITS.receiptsPerTaxYear;

/** How many people a plan covers: the payer, or the payer and one other person. */
export type PlanPeople = 1 | 2;

/** A plan's price in en-GB currency: pence only when there are some ("£4.99", "£45"). */
export function formatPlusPrice(plan: BillingPlan, people: PlanPeople = 1): string {
  const price = people === 2 ? BUSINESS_DETAILS.priceForTwo : BUSINESS_DETAILS.price;
  return formatPrice(price.value[plan]);
}

/** A plan's price with how often it is paid: "£4.99 a month", "£44.99 a year". */
export function plusPriceLine(plan: BillingPlan, people: PlanPeople = 1): string {
  return `${formatPlusPrice(plan, people)} ${PLAN_ACTION.plans[plan].period}`;
}

/** How a plan is paid, and what a year paid at once saves: "£14.89 less than 12 monthly payments". */
export function plusPaidLine(plan: BillingPlan, people: PlanPeople = 1): string {
  if (plan === "monthly") {
    return "Paid every month";
  }
  const { monthly, annual } = (people === 2 ? BUSINESS_DETAILS.priceForTwo : BUSINESS_DETAILS.price)
    .value;
  return `${formatPrice(monthly * 12 - annual)} less than 12 monthly payments`;
}

/** Whether a value names one of the plans sold through Stripe Checkout. */
export function isBillingPlan(value: unknown): value is BillingPlan {
  return typeof value === "string" && (BILLING_PLANS as ReadonlyArray<string>).includes(value);
}
