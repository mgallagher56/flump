/**
 * Savings goals (owner, 10 Dec 2026): a goal on a savings or investment account, such as a
 * holiday or a purchase. For each goal: how far the account has got, an estimate of how long the
 * rest could take, and the person's savings with the goal's amount spent, today and at the month
 * the goal is estimated to be reached. Web's Savings page and account page and the mobile app's
 * screens all read these, so they show the same figures.
 *
 * Bases:
 * - A goal belongs to its account, so progress and time use the account's whole balance, monthly
 *   saving and rate, as the account page shows them. Each goal on an account is measured against
 *   the whole account on its own; goals do not split the balance between them.
 * - Savings after spending are at the person's share, like the Savings total: a joint account's
 *   goal takes the person's share of its amount.
 * - The forward figure grows each savings account on its own at its own rate and monthly saving,
 *   on the same monthly basis as "Time to a target" (`calculateMonthsToSavingsGoal`).
 */

import { accountCategory } from "./account-category.js";
import { calculateMonthsToSavingsGoal, futureValue } from "./forecast.js";
import { applyAccountShare } from "./joint-share.js";
import { selectSavingsTotals } from "./picture/selectors/savings-totals.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { monthlyRateFromAer } from "./savings-interest.js";
import {
  formatSavingsDuration,
  formatSavingsYears,
  GOAL_SEARCH_MONTHS,
  isSavingsAccountType,
  savingsPageAccounts,
} from "./savings-page.js";
import { getUkCalendarDateNumbers } from "./uk-tax-year-calendar.js";

/**
 * Whether a new goal may be set on an account of this type: savings and investment accounts only
 * (owner, 10 Dec 2026). Goals saved earlier on other types stay and can be changed or removed.
 */
export const canAccountTakeNewGoal = (type: unknown): boolean => isSavingsAccountType(type);

/** A saved goal as the API returns it. */
export interface SavingsGoalRecord {
  id: string;
  accountId: string;
  targetAmount?: number | null;
  targetDate?: string | null;
  label?: string | null;
}

/** A month of the year, 1 to 12. */
export interface GoalMonth {
  month: number;
  year: number;
}

export type SavingsGoalTime =
  /** No amount set, so there is nothing to measure. */
  | { status: "no-amount" }
  /** The account already holds the amount. */
  | { status: "reached" }
  | { status: "months"; months: number; reachBy: GoalMonth }
  /** Nothing goes in each month and the balance does not grow: no estimate. */
  | { status: "no-saving" }
  /** Not within `GOAL_SEARCH_MONTHS` at the account's saving and rate. */
  | { status: "not-reached" };

export interface SavingsGoalView {
  id: string;
  accountId: string;
  accountName: string;
  label: string | null;
  target: number | null;
  targetDate: string | null;
  /** The account's whole balance, never below 0. */
  saved: number;
  /** What is left to save, never below 0; null without an amount. */
  remaining: number | null;
  /** Whole percent of the amount saved, 0 to 100; null without an amount above 0. */
  percent: number | null;
  time: SavingsGoalTime;
  /**
   * The person's savings total with their share of the amount spent today; null without one,
   * and for a goal on a child's account, which is not met from the person's savings.
   */
  afterToday: number | null;
  /**
   * The person's savings total at `time.reachBy` with their share of the amount spent then; null
   * unless `time.status` is "months", and for a goal on a child's account.
   */
  afterAtReach: number | null;
}

export interface SavingsGoalsInput {
  accounts: ReadonlyArray<RawAccount>;
  details: ReadonlyArray<RawAccountDetail>;
  goals: ReadonlyArray<SavingsGoalRecord>;
  /** The month the estimate starts from (this month). */
  today: GoalMonth;
}

export interface SavingsGoals {
  /** Goals on savings and investment accounts, in the order given. */
  goals: Array<SavingsGoalView>;
  /** The person's savings total (the Savings page total). */
  savingsTotal: number;
  /** The person's share of every goal amount on their own accounts added up; 0 with none. */
  goalsTotal: number;
  /** The savings total with every goal spent today; null without a goal amount. */
  afterAllToday: number | null;
}

const finite = (value: unknown): number => {
  const n = Number(value);
  return Number.isFinite(n) ? n : 0;
};

/** The UK (Europe/London) month of `now`, where a goal's estimate starts. */
export function goalMonthOf(now: Date): GoalMonth {
  const [year, month] = getUkCalendarDateNumbers(now);
  return { year, month };
}

/** `today` plus `months`. */
export function addGoalMonths(today: GoalMonth, months: number): GoalMonth {
  const index = today.year * 12 + (today.month - 1) + months;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

/** One account's estimate: its whole balance, monthly saving and AER. */
function goalTime(account: RawAccount, target: number | null, today: GoalMonth): SavingsGoalTime {
  if (target === null) {
    return { status: "no-amount" };
  }
  const balance = Math.max(0, finite(account.balance));
  if (balance >= target) {
    return { status: "reached" };
  }
  const monthly = Math.max(0, finite(account.monthlyContribution));
  const rate = Math.max(0, finite(account.interestRate));
  if (monthly === 0 && (rate === 0 || balance === 0)) {
    return { status: "no-saving" };
  }
  const result = calculateMonthsToSavingsGoal({
    starting: balance,
    monthly,
    annualRatePct: rate,
    goal: target,
    maxMonths: GOAL_SEARCH_MONTHS,
  });
  if (result.status === "months") {
    return {
      status: "months",
      months: result.months,
      reachBy: addGoalMonths(today, result.months),
    };
  }
  return result.status === "reached" ? { status: "reached" } : { status: "not-reached" };
}

/**
 * The person's savings total after `months`: each savings account grown on its own at its AER
 * with its monthly saving, both at the person's share.
 */
function projectedSavingsTotal(
  accounts: ReadonlyArray<RawAccount & { balance: number }>,
  months: number,
): number {
  return accounts.reduce(
    (sum, account) =>
      sum +
      futureValue(
        account.balance,
        applyAccountShare(Math.max(0, finite(account.monthlyContribution)), account),
        monthlyRateFromAer(finite(account.interestRate)),
        months,
      ),
    0,
  );
}

/**
 * The goals on the person's savings and investment accounts, with progress, time and savings
 * after spending. Goals on other account types and on accounts not in `accounts` are left out.
 */
export function selectSavingsGoals(input: SavingsGoalsInput): SavingsGoals {
  // Balances at the person's share, and the Savings total from its one home (Law 16).
  const shared = savingsPageAccounts(input.accounts, input.details);
  const savingsTotal = selectSavingsTotals(
    new PortfolioSnapshot([...input.accounts], [...input.details]),
  ).balance;
  const byId = new Map(input.accounts.map((account) => [account.id, account]));

  let goalsTotal = 0;
  let anyAmount = false;
  const goals: Array<SavingsGoalView> = [];
  for (const goal of input.goals) {
    const account = byId.get(goal.accountId);
    if (!account || !isSavingsAccountType(account.type)) {
      continue;
    }
    const amount = goal.targetAmount ?? null;
    const target = amount !== null && Number.isFinite(amount) && amount >= 0 ? amount : null;
    const saved = Math.max(0, finite(account.balance));
    const time = goalTime(account, target, input.today);
    const shareOfTarget = target === null ? 0 : applyAccountShare(target, account);
    // A child's goal is met from the child's own money, so it never comes off the person's total.
    const fromOwnSavings = target !== null && accountCategory(account) !== "childSavings";
    if (fromOwnSavings) {
      anyAmount = true;
      goalsTotal += shareOfTarget;
    }
    goals.push({
      id: goal.id,
      accountId: goal.accountId,
      accountName: account.name || "Savings account",
      label: goal.label ?? null,
      target,
      targetDate: goal.targetDate ?? null,
      saved,
      remaining: target === null ? null : Math.max(0, target - saved),
      percent:
        target === null || target <= 0 ? null : Math.min(100, Math.floor((saved / target) * 100)),
      time,
      afterToday: fromOwnSavings ? savingsTotal - shareOfTarget : null,
      afterAtReach:
        fromOwnSavings && time.status === "months"
          ? projectedSavingsTotal(shared, time.months) - shareOfTarget
          : null,
    });
  }
  return {
    goals,
    savingsTotal,
    goalsTotal,
    afterAllToday: anyAmount ? savingsTotal - goalsTotal : null,
  };
}

// ---------------------------------------------------------------------------------------------
// Words, shared by web and the mobile app so both say the same thing

const MONTH_NAMES = [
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

/** "April 2027". */
export const formatGoalMonth = (month: GoalMonth): string =>
  `${MONTH_NAMES[month.month - 1] ?? ""} ${month.year}`;

/** The month of an ISO date ("2027-06-01" is June 2027), or null when it is not one. */
export function goalDateMonth(isoDate: string | null): GoalMonth | null {
  const match = isoDate ? /^(\d{4})-(\d{2})-\d{2}$/.exec(isoDate) : null;
  if (!match) {
    return null;
  }
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : null;
}

/** Formats whole pounds, hiding amounts where the person chose to. */
export type GoalPounds = (value: number) => string;

/** The goal's name: what it is for, or a plain name when none was given. */
export const goalTitle = (view: Pick<SavingsGoalView, "label">): string => view.label ?? "Goal";

/** "£2,000 of £3,000 saved.", or null without an amount. */
export function goalProgressText(view: SavingsGoalView, pounds: GoalPounds): string | null {
  if (view.target === null) {
    return null;
  }
  const shown = Math.round(Math.min(view.saved, view.target));
  return `${pounds(shown)} of ${pounds(Math.round(view.target))} saved.`;
}

/** How long the rest could take, as an estimate. */
export function goalTimeText(view: SavingsGoalView): string {
  switch (view.time.status) {
    case "no-amount":
      return "Set an amount to see how long it could take.";
    case "reached":
      return "The account already holds this amount.";
    case "months":
      return `Estimated time to reach it: ${formatSavingsDuration(view.time.months)}, around ${formatGoalMonth(view.time.reachBy)}.`;
    case "no-saving":
      return "No estimate yet. The account has no monthly saving or interest rate set.";
    case "not-reached":
      return `This estimate does not reach it within ${formatSavingsYears(GOAL_SEARCH_MONTHS / 12)}.`;
  }
}

/** "You set this for June 2027.", or null without a date. Says nothing more once it passes. */
export function goalDateText(view: Pick<SavingsGoalView, "targetDate">): string | null {
  const month = goalDateMonth(view.targetDate);
  return month ? `You set this for ${formatGoalMonth(month)}.` : null;
}

/** Savings with the goal spent today, or null without an amount. */
export function goalSpentTodayText(view: SavingsGoalView, pounds: GoalPounds): string | null {
  if (view.afterToday === null) {
    return null;
  }
  // `|| 0` turns -0 (a result between -0.5 and 0) into 0, so it never reads "-£0".
  const after = Math.round(view.afterToday) || 0;
  return after >= 0
    ? `Spent today, it would leave your savings at ${pounds(after)}.`
    : `This goal is ${pounds(-after)} more than your savings today.`;
}

/** Savings with the goal spent when it is reached, or null without an estimated month. */
export function goalSpentAtReachText(view: SavingsGoalView, pounds: GoalPounds): string | null {
  if (view.afterAtReach === null || view.time.status !== "months") {
    return null;
  }
  const after = Math.round(view.afterAtReach) || 0;
  const month = formatGoalMonth(view.time.reachBy);
  return after >= 0
    ? `Spent in ${month}, your savings could be ${pounds(after)}.`
    : `In ${month}, this goal could be ${pounds(-after)} more than your savings.`;
}

/** Savings with every goal spent today, or null without a goal amount. */
export function goalsSpentTodayText(goals: SavingsGoals, pounds: GoalPounds): string | null {
  if (goals.afterAllToday === null) {
    return null;
  }
  const after = Math.round(goals.afterAllToday) || 0;
  return after >= 0
    ? `With every goal spent today, your savings would be ${pounds(after)}.`
    : `Your goals add up to ${pounds(-after)} more than your savings today.`;
}
