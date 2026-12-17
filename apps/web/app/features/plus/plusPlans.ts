import { BILLING_PLANS } from "@flump/api-contract";
import type { BillingPlan } from "@flump/api-contract";

/**
 * Flump Plus prices and the free plan's limits: the one home for these figures in the web app.
 * Stripe holds the real prices; these are the words the Plus page shows beside each option, and
 * the signed key terms (plusCopy.ts) quote the same figures.
 */

/** Price of each plan in pence, as Stripe charges it. */
const PLUS_PRICE_PENCE: Readonly<Record<BillingPlan, number>> = {
  monthly: 499,
  annual: 4499,
  lifetime: 14_900,
};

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
export const FREE_INVOICES_PER_MONTH = 3;

/** Receipts someone on Flump (the free plan) can attach each tax year. */
export const FREE_RECEIPTS_PER_TAX_YEAR = 20;

const wholePounds = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 0,
  maximumFractionDigits: 0,
});
const withPence = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
});

/** A plan's price in en-GB currency: pence only when there are some ("£4.99", "£149"). */
export function formatPlusPrice(plan: BillingPlan): string {
  const pence = PLUS_PRICE_PENCE[plan];
  return (pence % 100 === 0 ? wholePounds : withPence).format(pence / 100);
}

/** A plan's price with how often it is paid: "£4.99 a month", "£149 once". */
export function plusPriceLine(plan: BillingPlan): string {
  return `${formatPlusPrice(plan)} ${PERIOD[plan]}`;
}

/** Whether a value names one of the plans sold through Stripe Checkout. */
export function isBillingPlan(value: unknown): value is BillingPlan {
  return typeof value === "string" && (BILLING_PLANS as ReadonlyArray<string>).includes(value);
}
