import { BILLING_PLANS } from "@flump/api-contract";
import type { BillingPlan } from "@flump/api-contract";
import { BUSINESS_DETAILS, FREE_PLAN_LIMITS, formatPrice } from "@flump/business-details";

/**
 * Flump Plus prices and the free plan's limits in the web app. The prices come from
 * `@flump/business-details`, their one home, which the marketing pricing page reads too; Stripe
 * charges the same figures. The signed key terms (plusCopy.ts) quote them, and a test holds the two
 * together.
 */

/** How often each plan is paid, as the option says it. */
const PERIOD: Readonly<Record<BillingPlan, string>> = {
  monthly: "a month",
  annual: "a year",
  lifetime: "once",
};

/** The option names, in the order the Plus page lists them. */
export const PLUS_PLAN_OPTIONS: ReadonlyArray<{ plan: BillingPlan; label: string }> = [
  { plan: "monthly", label: "Monthly" },
  { plan: "annual", label: "Annual" },
  { plan: "lifetime", label: "Lifetime" },
];

/** Invoices someone on Flump (the free plan) can issue each calendar month. */
export const FREE_INVOICES_PER_MONTH = FREE_PLAN_LIMITS.invoicesPerMonth;

/** Receipts someone on Flump (the free plan) can attach each tax year. */
export const FREE_RECEIPTS_PER_TAX_YEAR = FREE_PLAN_LIMITS.receiptsPerTaxYear;

/** A plan's price in en-GB currency: pence only when there are some ("£4.99", "£149"). */
export function formatPlusPrice(plan: BillingPlan): string {
  return formatPrice(BUSINESS_DETAILS.price.value[plan]);
}

/** A plan's price with how often it is paid: "£4.99 a month", "£149 once". */
export function plusPriceLine(plan: BillingPlan): string {
  return `${formatPlusPrice(plan)} ${PERIOD[plan]}`;
}

/** Whether a value names one of the plans sold through Stripe Checkout. */
export function isBillingPlan(value: unknown): value is BillingPlan {
  return typeof value === "string" && (BILLING_PLANS as ReadonlyArray<string>).includes(value);
}
