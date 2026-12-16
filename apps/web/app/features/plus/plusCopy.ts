import type { BillingPlan, EntitlementsResponse } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import { longDate } from "~/features/legal/terms";
import { FREE_INVOICES_PER_MONTH, FREE_RECEIPTS_PER_TAX_YEAR } from "./plusPlans";

/**
 * The key terms shown above the payment button for each plan. Signed wording (an independent
 * decider signed it; the owner approved the full refund): never reword, shorten or split it.
 */
export const PLUS_KEY_TERMS: Readonly<Record<BillingPlan, string>> = {
  monthly:
    "Flump Plus monthly. £4.99 a month, paid today and then every month. It renews until you cancel. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the month you have paid for. You can change your mind within 14 days of your first payment and get a full refund. To ask, use Send feedback in the menu.",
  annual:
    "Flump Plus annual. £44.99 a year, paid today and then every year. It renews until you cancel. You can cancel online at any time in Settings, under Manage subscription. Plus then stays on until the end of the year you have paid for. You can change your mind within 14 days of your first payment and get a full refund. To ask, use Send feedback in the menu.",
  lifetime:
    "Flump Plus lifetime. £149, paid once today. It does not renew. Lifetime means for as long as Flump runs. You can change your mind within 14 days of paying and get a full refund. To ask, use Send feedback in the menu.",
};

/** The required tick box under the key terms. Signed wording, as above. */
export const PLUS_TICK_LABEL =
  "I have read the key terms. I want Flump Plus to start today and to pay now.";

/** The name of each plan as the app says it. The free plan is just "Flump". */
export const FREE_PLAN_NAME = "Flump";
export const PLUS_PLAN_NAME = "Flump Plus";

/** Where Plus can be hit while using Flump: a Plus feature or a free-plan limit. */
export const PLUS_PROMPT_KINDS = ["bankSync", "connectAi", "invoices", "receipts"] as const;
export type PlusPromptKind = (typeof PLUS_PROMPT_KINDS)[number];

/** The short, factual note shown where Plus is needed. Never an error, never pressure. */
export const PLUS_PROMPT_MESSAGE: Readonly<Record<PlusPromptKind, string>> = {
  bankSync: "Connecting a bank is part of Flump Plus.",
  connectAi: "Connecting an AI assistant is part of Flump Plus.",
  invoices: `You have issued ${FREE_INVOICES_PER_MONTH} invoices this month, the most on Flump. Flump Plus has no limit.`,
  receipts: `We saved the record without the receipt. You have attached ${FREE_RECEIPTS_PER_TAX_YEAR} receipts this tax year, the most on Flump. Flump Plus has no limit.`,
};

/** The link every prompt carries to the Plus page. */
export const PLUS_PROMPT_LINK = "See Flump Plus";

/** The Plus page and the Settings tab that holds the plan section. */
export const PLUS_PAGE_PATH = "/app/plus";
export const PLAN_SETTINGS_PATH = "/app/settings?tab=security";

/**
 * The line under the plan's name: "Lifetime" for Plus with no end date, the date Plus is paid
 * until for a Stripe plan, or the date it ends for any other grant. Dates are the UK calendar
 * date of the instant, in full ("16 January 2027"). Null on Flump (the free plan).
 */
export function planStatusLine(entitlements: EntitlementsResponse): string | null {
  if (!entitlements.plus) {
    return null;
  }
  if (entitlements.until === null) {
    return "Lifetime";
  }
  const date = longDate(getUkCalendarDate(new Date(entitlements.until)));
  return entitlements.source === "stripe" ? `Paid until ${date}` : `Until ${date}`;
}
