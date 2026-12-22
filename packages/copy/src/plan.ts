/**
 * Settings' "Your plan" words (Flump Plus), shown by web and the phone. Words only one app shows
 * say "Web." or "Phone." on their line. Web reads the plan before the page draws, so the loading
 * and offline lines are the phone's.
 */
import type { EntitlementsResponse } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine/check-in";

export const PLAN = {
  title: "Your plan",
  description: "The plan your account is on.",
  /** The free plan is just "Flump". */
  freeName: "Flump",
  plusName: "Flump Plus",
  /** Phone. Shown quietly while the plan is read, never flashing a name. */
  loading: "Loading your plan…",
  /**
   * Phone. The plan is not kept on the phone between launches, so offline with no plan
   * read since the app opened, there is nothing to show.
   */
  offline: "Seeing your plan needs a connection.",
  /** Phone. The read failed. The page reads again when it is opened again. */
  unavailable: "We could not load your plan. Try again later.",
  /** Web. */
  unavailableWeb: "We could not load your plan. Reload the page to try again.",
} as const;

/** "16 January 2027". */
function longDate(isoDate: string): string {
  const [year, month, day] = isoDate.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)));
}

/**
 * The line under the plan's name: "Lifetime" for Plus with no end date, "Paid until 16 January 2027" for a
 * Stripe plan, "Until 16 January 2027" for any other grant (UK calendar date). Null on Flump.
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

/** How often each plan is paid. */
export type StorePlan = "monthly" | "annual" | "lifetime";

/** Web's button to Stripe's page, which the phone's Stripe line names. */
const MANAGE_SUBSCRIPTION = "Manage subscription";

/**
 * The buy and manage controls under "Your plan". Phone, except the plan names and how often each
 * is paid (`label` and `period`) and `manageSubscription`: web sells Plus through Stripe. Prices
 * are never written here: the phone's come from the store, in the person's currency.
 */
export const PLAN_ACTION = {
  plans: {
    monthly: { label: "Monthly", period: "a month", buy: "Buy Flump Plus monthly" },
    annual: { label: "Annual", period: "a year", buy: "Buy Flump Plus annual" },
    lifetime: { label: "Lifetime", period: "once", buy: "Buy Flump Plus lifetime" },
  },
  /** Shows the plans and their prices, which are read from the store only once asked for. */
  seePlans: "See plans",
  restore: "Restore purchases",
  loading: "Loading plans…",
  retry: "Try again",
  checkAgain: "Check again",
  loadFailed: "We could not load the plans from the store. Nothing has changed. Try again.",
  purchaseFailed: "The store did not take the payment. Nothing has changed. Try again.",
  restoreFailed: "We could not restore your purchases. Nothing has changed. Try again.",
  /** RevenueCat does not know who is signed in yet (a sign-in to the store failed and still does). */
  storeNotReady: "The store is not ready. Try again in a moment.",
  pending:
    "The store is still working on your payment. Your plan changes here once it goes through.",
  purchased: "The store took your payment. Your plan can take a moment to change here.",
  restored:
    "The store restored your purchases. Any Flump Plus bought with this account shows here soon.",
  manageAppStore: "Manage or cancel your plan in the App Store",
  manageGooglePlay: "Manage or cancel your plan in Google Play",
  /** Plus bought in the other phone's store, which this phone cannot open. */
  boughtInAppStore:
    "You bought Flump Plus through the App Store, so you manage it on an iPhone or iPad.",
  boughtInGooglePlay:
    "You bought Flump Plus through Google Play, so you manage it on an Android phone or tablet.",
  /** Web. The button that opens Stripe's page. */
  manageSubscription: MANAGE_SUBSCRIPTION,
  /** Plus paid through Stripe: web's button, named but not linked. */
  stripe: `You pay for Flump Plus on the website. To cancel or change plan, use ${MANAGE_SUBSCRIPTION} in Settings there.`,
  /** A lifetime or owner grant: nothing for the phone to manage. */
  manual: "Your Flump Plus is managed on the website.",
} as const;

/** "£4.99 a month", from the store's own price string. */
export const storePriceLine = (price: string, plan: StorePlan): string =>
  `${price} ${PLAN_ACTION.plans[plan].period}`;

/**
 * The Plus note for receipts: the record saved, the free plan's receipts this tax year are used
 * up. A note, not an error. Web passes its allowance.
 */
export const receiptPlusNote = (allowance: number) =>
  `We saved the record without the receipt. You have attached ${allowance} receipts this tax year, the most on Flump. Flump Plus has no limit.`;
