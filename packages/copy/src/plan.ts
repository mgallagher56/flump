/**
 * Settings' "Your plan" words (Flump Plus), shown by web and the phone. Words only one app shows
 * say "Web." or "Phone." on their line. Web reads the plan before the page draws, so the loading
 * and offline lines are the phone's.
 */
import type { EntitlementsResponse } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine/check-in";
import { longDate } from "./longDate.js";
import { PLUS_NAME } from "./menuWords.js";

export const PLAN = {
  title: "Your plan",
  description: "The plan your account is on.",
  /** The free plan is just "Flump". */
  freeName: "Flump",
  plusName: PLUS_NAME,
  /** Plus from somebody else's plan for two. */
  paidByOther: "Somebody else pays for it",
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

/**
 * The line under the plan's name: "No end date" for Plus given with none, "Paid until 16 January 2027" for a
 * Stripe plan, "Until 16 January 2027" for any other grant (UK calendar date). Null on Flump. When
 * somebody else pays, the date is theirs and the plan renews with it, so none is given.
 */
export function planStatusLine(entitlements: EntitlementsResponse): string | null {
  if (!entitlements.plus) {
    return null;
  }
  if (entitlements.shared) {
    return PLAN.paidByOther;
  }
  if (entitlements.until === null) {
    return "No end date";
  }
  const date = longDate(getUkCalendarDate(new Date(entitlements.until)));
  return entitlements.source === "stripe" ? `Paid until ${date}` : `Until ${date}`;
}

/** How often each plan is paid. */
export type StorePlan = "monthly" | "annual";

/**
 * The buy and manage controls under "Your plan". Phone, except the plan names and how often each
 * is paid (`label` and `period`) and `manageSubscription`: web sells Plus through Stripe. Prices
 * are never written here: the phone's come from the store, in the person's currency.
 */
export const PLAN_ACTION = {
  plans: {
    monthly: { label: "Monthly", period: "a month", buy: "Buy Flump Plus monthly" },
    annual: { label: "Annual", period: "a year", buy: "Buy Flump Plus annual" },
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
  manageSubscription: "Manage subscription",
  /** Plus paid through Stripe. Where it is managed and no more: no link and no price (store rules). */
  stripe: "You pay for Flump Plus on the website, so you manage or cancel it there.",
  /** An owner grant: nothing for the phone to manage. */
  manual: "Your Flump Plus is managed on the website.",
} as const;

/** Phone. The phone's two stores, as the renewal line and the deletion warning name them. */
export type PlanStore = "ios" | "android";
const STORE_NAME: Readonly<Record<PlanStore, string>> = {
  ios: "the App Store",
  android: "Google Play",
};

/** Phone. What Plus adds, above the buy buttons: both stores want it said before anyone pays. */
export const PLUS_ADDS = {
  heading: "What Plus adds",
  charts: "Your own charts on Home. You choose what each one counts.",
  plans: (plus: number) => `Up to ${plus} saved plans. The free plan saves one.`,
  invoices: (free: number) =>
    `No monthly limit on issuing invoices. On the free plan you can issue ${free} a month.`,
  receipts: (free: number) =>
    `No yearly limit on tax receipts. On the free plan you can attach ${free} each tax year.`,
  connectAi: "Connect AI: connect an AI assistant to Flump.",
  ask: (plus: number, free: number) =>
    `Up to ${plus} AI answers a month. On the free plan you get ${free}.`,
} as const;

/** Phone. The renewal terms beside the buy buttons. */
export const storeRenewalLine = (store: PlanStore): string =>
  `Your plan renews every month or every year until you cancel, and ${STORE_NAME[store]} takes each payment. You can cancel at any time in ${STORE_NAME[store]}. Plus then stays on until the end of the time you have paid for. Refunds follow ${STORE_NAME[store]}'s rules.`;

/** "£4.99 a month", from the store's own price string. */
export const storePriceLine = (price: string, plan: StorePlan): string =>
  `${price} ${PLAN_ACTION.plans[plan].period}`;

/**
 * The Plus note for receipts: the record saved, the free plan's receipts this tax year are used
 * up. A note, not an error. Web passes its allowance.
 */
export const receiptPlusNote = (allowance: number) =>
  `We saved the record without the receipt. You have attached ${allowance} receipts this tax year, the most on the free plan. Flump Plus has no limit.`;

/** In a new plan opened from "Things you could try", for a person without Flump Plus. */
export const TRY_PLUS_NOTE =
  "This form is part of Flump Plus. You can add any other change to this plan.";

export const GOAL_ORDER_PLUS_NOTE = "Keeping an order of your goals is part of Flump Plus.";

/** The link every note about Flump Plus carries to the plan. */
export const PLUS_PROMPT_LINK = "See Flump Plus";

/** The Plus note in the Home chart picker, for someone on the free plan. */
export const HOME_CHARTS_PLUS_NOTE =
  "Adding a chart or changing what one shows is part of Flump Plus.";

/** The Plus note under the choice of the app's colour, for someone on the free plan. */
export const APP_COLOUR_PLUS_NOTE = "Changing the colour is part of Flump Plus.";
