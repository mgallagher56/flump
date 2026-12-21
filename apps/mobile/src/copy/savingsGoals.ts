import { MAX_GOALS_PER_ACCOUNT, MAX_GOALS_PER_USER } from "@flump/api-contract";
/**
 * Savings goals' words (owner, 10 Dec 2026), copied from web's `SavingsGoals`, `GoalCard`,
 * `GoalForm` and `AccountGoalSection` so both apps say the same. The goal's own lines (progress,
 * time, savings after spending) come from the engine's wording functions in
 * `@flump/finance-engine/savings`, which web calls too.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: no
 * nudge, nothing grades the goal or the person, and nothing changes for a passed date (E35 N3).
 */
import { formatGoalMonth, goalDateMonth } from "@flump/finance-engine/savings";
import { formatCurrency } from "@flump/format";

/** Web's "Your goals" section. */
export const GOALS = {
  title: "Your goals",
  description: "Estimates from each account's balance, monthly saving and interest rate.",
  emptyDescription: "Add a goal to see how long it could take.",
  add: "Add a goal",
  change: "Change",
  remove: "Remove",
  saved: "Goal saved.",
  changed: "Goal changed.",
  removed: "Goal removed.",
  /** A failed read of the goals: never "no goals". */
  loadError: "We could not load your goals.",
  tryAgain: "Try again",
  /** Offline with no goals read yet. */
  offline: "Your goals show when you are back online.",
  /** The account page on a type that no longer takes new goals: web's section name, not shown. */
  accountGoalsLabel: "Account goals",
  /** Web's `AccountGoalSection` buttons. */
  changeGoal: "Change goal",
  removeGoal: "Remove goal",
} as const;

/** Web's `GoalForm`. */
export const GOAL_FORM = {
  addTitle: "Add a goal",
  changeTitle: "Change goal",
  label: "What are you saving for?",
  amount: "Amount",
  date: "By when (optional)",
  account: "Saving in",
  chooseAccount: "Choose an account",
  save: "Save goal",
  saveChanges: "Save changes",
  cancel: "Cancel",
  remove: "Remove goal",
  needLabelOrAmount: "Enter what you are saving for or an amount.",
  labelTooLong: "Use 120 characters or fewer.",
  get amountNegative() {
    return `Enter an amount of ${formatCurrency(0)} or more.`;
  },
  /** Mobile only: three date boxes that do not make a date (the accounts forms' words). */
  dateInvalid: "Enter a real date, such as 31 3 2027.",
  needAccount: "Choose the account you are saving in.",
  fixFields: "Check the highlighted fields.",
  /** Refused with 409: one account or the person holds the most goals Flump keeps. */
  limit: `An account can hold up to ${MAX_GOALS_PER_ACCOUNT} goals, and you can have up to ${MAX_GOALS_PER_USER}.`,
  /** Refused with 412. */
  conflict:
    "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
  /** The goal went somewhere else while its sheet was open (a change answered 404). */
  removedElsewhere: "This goal was removed somewhere else.",
} as const;

/** The remove confirmation. */
export const removeGoalTitle = (title: string) => `Remove ${title}?`;
export const REMOVE_GOAL_MESSAGE = "This only removes the goal. Your account and its balance stay.";

/** "Change Holiday" and "Remove Holiday": each button named apart in a list. */
export const changeGoalLabel = (title: string) => `Change ${title}`;
export const removeGoalLabel = (title: string) => `Remove ${title}`;

/** Opens the goal's account from the Savings screen. */
export const openGoalAccount = (name: string) => `Open ${name}`;

/**
 * A goal saved earlier on an account that no longer takes new ones, in web's
 * `formatGoalSummaryLine` words: "Goal: £2,000 owed by June 2027.".
 */
export function legacyGoalLine(
  goal: { targetAmount: number | null; targetDate: string | null; label: string | null },
  owed: boolean,
): string {
  const month = goalDateMonth(goal.targetDate);
  const datePart = month ? ` by ${formatGoalMonth(month)}` : "";
  if (goal.targetAmount !== null) {
    const amount = formatCurrency(Math.round(goal.targetAmount));
    return owed
      ? `Goal: ${amount} owed${datePart}.`
      : `Goal: ${amount} in this account${datePart}.`;
  }
  if (month) {
    return `Goal: by ${formatGoalMonth(month)}.`;
  }
  return goal.label ? `Goal: ${goal.label}.` : "Goal set.";
}

const MONTH_ONLY = (month: number) => formatGoalMonth({ month, year: 2000 }).split(" ")[0] ?? "";

/**
 * Web's `formatGoalReachedLine`, shown when an old goal's amount is met (a debt at or under it, any
 * other account at or over it): "Balance £1,204. You set this goal for June 2027.".
 */
export function legacyReachedLine(
  goal: { targetAmount: number | null; targetDate: string | null },
  balance: number,
  owed: boolean,
): string | null {
  if (goal.targetAmount === null) {
    return null;
  }
  const reached = owed ? balance <= goal.targetAmount : balance >= goal.targetAmount;
  if (!reached) {
    return null;
  }
  const shown = formatCurrency(Math.round(balance));
  const month = goalDateMonth(goal.targetDate);
  return month
    ? `Balance ${shown}. You set this goal for ${formatGoalMonth(month)}.`
    : `Balance ${shown}. You set this goal.`;
}

/**
 * Web's `formatGoalProgressLine`: how the balance moved since the first month recorded, or null
 * when nothing is recorded or it has not moved. A debt that went down is "paid off".
 */
export function legacyProgressLine(
  balance: number,
  earliest: { value: number; month: number } | null,
  owed: boolean,
): string | null {
  if (!earliest) {
    return null;
  }
  const delta = Math.round(balance - earliest.value);
  if (delta === 0) {
    return null;
  }
  const since = MONTH_ONLY(earliest.month);
  const amount = formatCurrency(Math.abs(delta));
  if (owed && delta < 0) {
    return `${amount} paid off since ${since}.`;
  }
  return `Balance changed by ${delta > 0 ? "+" : "\u2212"}${amount} since ${since}.`;
}
