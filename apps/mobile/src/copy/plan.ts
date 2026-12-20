/**
 * Settings' "Your plan" words (Flump Plus), copied from web's `PlanSection` and `plusCopy.ts` so
 * both apps say the same. Web's `planCopyParity.test.tsx` pins each one to web's own. The loading,
 * offline and could-not-load lines are the app's own, in web's style: web reads the plan before
 * the page draws and says "Reload the page", which the app has no use for.
 */
import type { EntitlementsResponse } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine/check-in";

export const PLAN = {
  /** Web's section title and description. */
  title: "Your plan",
  description: "The plan your account is on.",
  /** Web's `FREE_PLAN_NAME` and `PLUS_PLAN_NAME`. The free plan is just "Flump". */
  freeName: "Flump",
  plusName: "Flump Plus",
  /** The app's own: shown quietly while the plan is read, never flashing a name. */
  loading: "Loading your plan…",
  /**
   * The app's own: the plan is not kept on the phone between launches, so offline with no plan
   * read since the app opened, there is nothing to show.
   */
  offline: "Seeing your plan needs a connection.",
  /** The app's own: the read failed. The page reads again when it is opened again. */
  unavailable: "We could not load your plan. Try again later.",
} as const;

/** "16 January 2027", as web's `longDate`. */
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
 * Web's `planStatusLine`: "Lifetime" for Plus with no end date, "Paid until 16 January 2027" for a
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

/** How often each store plan is paid, as web's `plusPlans.ts` says it. */
export type StorePlan = "monthly" | "annual" | "lifetime";

/**
 * The buy and manage controls under "Your plan" (the phone's own: web sells Plus through Stripe).
 * Plan names and how often each is paid are web's. Prices are never written here: they come from
 * the store, in the person's currency.
 */
export const PLAN_ACTION = {
  plans: {
    monthly: { label: "Monthly", period: "a month", buy: "Buy Flump Plus monthly" },
    annual: { label: "Annual", period: "a year", buy: "Buy Flump Plus annual" },
    lifetime: { label: "Lifetime", period: "once", buy: "Buy Flump Plus lifetime" },
  },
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
  /** Plus paid through Stripe: web's "Manage subscription" button, named but not linked. */
  stripe:
    "You pay for Flump Plus on the website. To cancel or change plan, use Manage subscription in Settings there.",
  /** A lifetime or owner grant: nothing for the phone to manage. */
  manual: "Your Flump Plus is managed on the website.",
} as const;

/** "£4.99 a month", from the store's own price string. */
export const storePriceLine = (price: string, plan: StorePlan): string =>
  `${price} ${PLAN_ACTION.plans[plan].period}`;
