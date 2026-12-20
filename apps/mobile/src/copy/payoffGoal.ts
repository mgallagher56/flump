/**
 * "Paid off by" words (owner, 18 Dec 2026), copied from web's `PayoffGoal` so both apps say the
 * same. The goal's own title and lines come from the engine's `payoffGoalMonthLabel` and
 * `payoffGoalLines` in `@flump/finance-engine/debt`, which web calls too.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only:
 * nothing here changes the payment (advice boundary R5), and a near or far month reads the same.
 */
import { formatCurrency } from "@flump/format";

/** Whole pounds, as web's account page rounds the paid-off-by figures ("£1,197"). */
export const payoffPounds = (value: number): string => formatCurrency(Math.round(value));

export const PAYOFF_GOAL = {
  title: "Paid off by",
  description: "Pick a month to see the monthly payment it takes to clear this.",
  set: "Set a month",
  change: "Change month",
  remove: "Remove",
  month: "Month",
  year: "Year",
  chooseMonth: "Choose a month",
  chooseYear: "Choose a year",
  save: "Save month",
  saving: "Saving…",
  cancel: "Cancel",
  saved: "Month saved.",
  changed: "Month changed.",
  removed: "Month removed.",
  needBoth: "Choose a month and a year.",
  notLater: "Choose a month after this one.",
  /** A failed read of the goals: never "no month set". */
  loadError: "We could not load your paid-off-by month.",
  tryAgain: "Try again",
  /** Offline with no goals read yet. */
  offline: "Your paid-off-by month shows when you are back online.",
  /** Another device set one first (409 goal_payoff_exists): the list is read again. */
  exists: "A month is already set for this. It now shows here.",
  /** Changed or removed on another device (412 or 404). */
  conflict: "This month was changed somewhere else. It now shows the latest.",
  removedElsewhere: "This month was removed somewhere else.",
  removeTitle: "Remove the paid-off-by month?",
  removeMessage: "The monthly payment worked out for it goes too. Your debt is not changed.",
} as const;

export const MONTH_NAMES = [
  "January",
  "February",
  "March",
  "April",
  "May",
  "June",
  "July",
  "August",
  "September",
  "October",
  "November",
  "December",
] as const;
