import { isAreaOpen } from "./home-area-access.js";
import type { HomeAreaAccess, HomeAreaRule } from "./home-area-access.js";
import { accountOfItem } from "./home-layout-choices.js";

/**
 * The cards a person can add to Home beside the section cards (owner, 25 December 2026). None is on
 * Home until it is added, so each lives only in `homeLayout`, under its own key. A card that follows
 * one account has a key of its own for each account (`accountItemKey`).
 */
export const HOME_EXTRA_CARDS = [
  "income",
  "leftOver",
  "billsAhead",
  "goals",
  "nextDates",
  "breathingRoom",
  "retirementIncome",
  "workLog",
  "taxPot",
  "groupExpenses",
  "allowances",
  "savedPlan",
  "business",
] as const;
export type HomeExtraCard = (typeof HOME_EXTRA_CARDS)[number];

export const isExtraCard = (key: string): key is HomeExtraCard =>
  HOME_EXTRA_CARDS.some((card) => card === key);

/** Whether a place on Home is one of these cards or follows an account. */
export const isExtraItem = (key: string): boolean =>
  isExtraCard(key) || accountOfItem(key) !== null;

/** The area each card's figure belongs to, and the switch that shows or hides that area. */
const CARD_AREA: Readonly<Record<HomeExtraCard, HomeAreaRule>> = {
  income: { area: "pay" },
  leftOver: { area: "budget" },
  billsAhead: { area: "yearlyBills" },
  goals: { area: "savingsGoals" },
  nextDates: { area: "accountsList" },
  breathingRoom: { area: "budget" },
  retirementIncome: { area: "retirement", onWith: "retirement" },
  workLog: { area: "workLog", onWith: "invoicing" },
  taxPot: { area: "taxPot", onWith: "tax" },
  groupExpenses: { area: "splitCosts", onWith: "splitCosts" },
  allowances: { area: "allowances" },
  savedPlan: { area: "plans" },
  business: { area: "business", onWith: "business" },
};

/** The cards whose area is open to this person, on for them, and in their country. */
export const openExtraCards = (access: HomeAreaAccess): Array<HomeExtraCard> =>
  HOME_EXTRA_CARDS.filter((card) => isAreaOpen(CARD_AREA[card], access));
