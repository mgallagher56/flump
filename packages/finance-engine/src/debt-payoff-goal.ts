/**
 * "Paid off by" goals (owner, 18 Dec 2026): a date the person sets on a credit card, a loan or a
 * mortgage, and the monthly payment it would take to clear the debt by then. Web's account page
 * and Cards and loans page and the mobile app's screens all read these, so they show the same
 * figures.
 *
 * Stored as the debt's account goal with a target date and no amount (clearing the whole balance
 * is the amount). Goals saved on a debt before this, with an amount, stay as they were.
 *
 * Bases:
 * - The whole debt: its whole balance and its whole stored monthly payment, joint or not, since a
 *   lender is paid the whole payment.
 * - Months: from next month up to and including the goal's month, so a goal for December 2027 set
 *   in December 2026 leaves 12 payments.
 * - The payment is found by running the same month by month schedule as the Debt page
 *   (`calculateDebtSchedule`), so a 0% deal ending on the way is charged its rate after the deal
 *   (the assumed rate when none is saved, and the result says so).
 * - The figure is a fact about the person's own numbers, not a suggestion to pay it (advice
 *   boundary R1, R2), and nothing on screen changes a payment from it (R5).
 */

import { categorizeAccountType } from "./account-category.js";
import { calculateDebtSchedule } from "./debt-payoff.js";
import type { DebtItem } from "./types.js";
import { getUkCalendarDateNumbers } from "./uk-tax-year-calendar.js";

/** A month of the year, 1 to 12. */
export interface PayoffGoalMonth {
  month: number;
  year: number;
}

/** The furthest a goal is worked out: 50 years of months. */
export const PAYOFF_GOAL_MAX_MONTHS = 600;

/**
 * Whether a paid-off-by date may be set on an account of this type: a credit card, a loan or a
 * mortgage (owner, 18 Dec 2026). A student loan is repaid from income, so it takes none.
 */
export function canAccountTakePayoffGoal(type: unknown): boolean {
  const category = categorizeAccountType(typeof type === "string" ? type : "");
  return category === "debt" || category === "mortgages";
}

/** A saved goal as the API returns it. */
export interface PayoffGoalRecord {
  id: string;
  accountId: string;
  targetAmount?: number | null;
  targetDate?: string | null;
  label?: string | null;
}

/**
 * Whether a goal on an account of this type is a paid-off-by goal: a date and no amount on a
 * debt. A goal saved on a debt with an amount is an older kind and is shown as it was.
 */
export function isPayoffGoal(
  goal: Pick<PayoffGoalRecord, "targetAmount" | "targetDate">,
  accountType: unknown,
): boolean {
  return (
    canAccountTakePayoffGoal(accountType) &&
    (goal.targetAmount === null || goal.targetAmount === undefined) &&
    typeof goal.targetDate === "string" &&
    goal.targetDate !== ""
  );
}

/** Each debt's paid-off-by month ('YYYY-MM-DD') by account id, for the Cards and loans rows. */
export function payoffMonthsByAccount(
  goals: ReadonlyArray<Pick<PayoffGoalRecord, "accountId" | "targetAmount" | "targetDate">>,
  accounts: ReadonlyArray<{ id?: unknown; type?: unknown }>,
): Record<string, string> {
  const types = new Map(accounts.map((account) => [String(account.id), account.type]));
  const months: Record<string, string> = {};
  for (const goal of goals) {
    if (goal.targetDate && isPayoffGoal(goal, types.get(goal.accountId))) {
      months[goal.accountId] = goal.targetDate;
    }
  }
  return months;
}

/** The debt as the goal reads it: whole figures, as stored. */
export interface PayoffGoalDebt {
  id: string;
  name: string;
  /** The whole amount owed, positive. */
  balance: number;
  /** The APR (or a mortgage's rate), or null when none is saved. */
  apr: number | null;
  /** The whole stored monthly payment, or null when none is saved above £0. */
  monthlyPayment: number | null;
  /** A card's 0% deal end date, 'YYYY-MM-DD', when saved. */
  promoZeroPercentUntil?: string | null;
}

const finiteOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** The debt from a stored account row: liabilities are stored as minus the amount owed. */
export function payoffGoalDebtFromAccount(account: {
  id?: string;
  name?: string;
  balance?: number | string;
  interestRate?: number | string | null;
  monthlyContribution?: number | string | null;
  promoZeroPercentUntil?: string | null;
}): PayoffGoalDebt {
  const payment = finiteOrNull(account.monthlyContribution);
  return {
    id: String(account.id ?? ""),
    name: account.name || "Debt",
    balance: Math.abs(finiteOrNull(account.balance) ?? 0),
    apr: finiteOrNull(account.interestRate),
    monthlyPayment: payment !== null && payment > 0 ? payment : null,
    promoZeroPercentUntil: account.promoZeroPercentUntil || null,
  };
}

export type PayoffGoalOutcome =
  /** Nothing is owed. */
  | { status: "paid-off" }
  /** No date, or not a date. */
  | { status: "no-date" }
  /** The goal's month is this month or earlier: no payment months are left to work it out. */
  | { status: "date-passed" }
  /** The goal's month is more than `PAYOFF_GOAL_MAX_MONTHS` away: not worked out. */
  | { status: "too-far" }
  /** No rate saved: working it out at 0% would understate the payment. */
  | { status: "no-apr" }
  | {
      status: "plan";
      /** Payments left up to and including the goal's month. */
      months: number;
      /** The monthly payment that clears it by then, rounded up to the whole pound. */
      monthlyNeeded: number;
      /** Interest charged along the way at that payment, to the penny. */
      interest: number;
      /** The stored monthly payment, or null when none is saved. */
      monthlyNow: number | null;
      /** How much more than `monthlyNow` it takes, never below 0; null without one. */
      extraNeeded: number | null;
      /**
       * The month the stored payment clears it, or null when it does not within
       * `PAYOFF_GOAL_MAX_MONTHS` (or no payment is saved).
       */
      nowClearsBy: PayoffGoalMonth | null;
      /** A 0% deal ends on the way and no rate after it is saved: the assumed rate is used. */
      revertAssumed: boolean;
    };

/**
 * The UK (Europe/London) month of `now`. The same as savings-goals.ts `goalMonthOf`, kept here so
 * the Debt entry does not bundle the savings goal module (Metro keeps every export it imports).
 */
export function payoffGoalMonthOf(now: Date): PayoffGoalMonth {
  const [year, month] = getUkCalendarDateNumbers(now);
  return { year, month };
}

/** The month of an ISO date ("2027-06-01" is June 2027), or null when it is not one. */
export function payoffGoalDateMonth(isoDate: string | null | undefined): PayoffGoalMonth | null {
  const match = isoDate ? /^(\d{4})-(\d{2})-\d{2}$/.exec(isoDate) : null;
  if (!match) {
    return null;
  }
  const month = Number(match[2]);
  return month >= 1 && month <= 12 ? { year: Number(match[1]), month } : null;
}

const monthIndex = (m: PayoffGoalMonth): number => m.year * 12 + (m.month - 1);

const addMonths = (from: PayoffGoalMonth, months: number): PayoffGoalMonth => {
  const index = monthIndex(from) + months;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
};

function asDebtItem(debt: PayoffGoalDebt, apr: number, payment: number): DebtItem {
  return {
    id: debt.id,
    name: debt.name,
    balanceGbp: debt.balance,
    interestRateApr: apr,
    minimumPaymentGbp: payment,
    debtType: "loan",
    promoAprExpiryDate: debt.promoZeroPercentUntil || undefined,
  };
}

/**
 * Pays `payment` a month from `now` for at most `maxMonths`: whether that clears the debt, in how
 * many months, and the interest charged.
 */
function runPayments(
  debt: PayoffGoalDebt,
  apr: number,
  payment: number,
  now: Date,
  maxMonths: number,
) {
  const result = calculateDebtSchedule([asDebtItem(debt, apr, payment)], 0, "AVALANCHE", {
    referenceDate: now,
    maxMonths,
  });
  return {
    cleared: result.payoffAchievable,
    months: result.monthsToPayoff,
    interest: result.totalInterestPaidGbp,
    revertAssumed: result.promoRevertAssumed.length > 0,
  };
}

/**
 * The paid-off-by goal for one debt: the monthly payment that clears the whole balance by the
 * goal's month, against what is paid now.
 */
export function selectPayoffGoal(input: {
  debt: PayoffGoalDebt;
  targetDate: string | null | undefined;
  now: Date;
}): PayoffGoalOutcome {
  const { debt, now } = input;
  const target = payoffGoalDateMonth(input.targetDate);
  if (target === null) {
    return { status: "no-date" };
  }
  if (!(debt.balance > 0.005)) {
    return { status: "paid-off" };
  }
  const months = monthIndex(target) - monthIndex(payoffGoalMonthOf(now));
  if (months < 1) {
    return { status: "date-passed" };
  }
  if (months > PAYOFF_GOAL_MAX_MONTHS) {
    return { status: "too-far" };
  }
  if (debt.apr === null) {
    return { status: "no-apr" };
  }
  const apr = Math.max(0, debt.apr);

  // The least whole-pound payment that clears it within `months`. Paying the balance plus a
  // month's interest at the highest rate it can be charged clears it in month 1, so that bounds
  // the search.
  const highestApr = Math.max(apr, debt.promoZeroPercentUntil ? 100 : 0);
  let low = 0;
  let high = Math.ceil(debt.balance * (1 + highestApr / 1200)) + 1;
  while (high - low > 1) {
    const mid = Math.floor((low + high) / 2);
    if (runPayments(debt, apr, mid, now, months).cleared) {
      high = mid;
    } else {
      low = mid;
    }
  }
  const needed = runPayments(debt, apr, high, now, months);

  const monthlyNow = debt.monthlyPayment;
  let nowClearsBy: PayoffGoalMonth | null = null;
  if (monthlyNow !== null) {
    const current = runPayments(debt, apr, monthlyNow, now, PAYOFF_GOAL_MAX_MONTHS);
    nowClearsBy = current.cleared ? addMonths(payoffGoalMonthOf(now), current.months) : null;
  }

  return {
    status: "plan",
    months,
    monthlyNeeded: high,
    interest: needed.interest,
    monthlyNow,
    // Against the saved payment to the pound, as the words show it.
    extraNeeded: monthlyNow === null ? null : Math.max(0, high - Math.round(monthlyNow)),
    nowClearsBy,
    revertAssumed: needed.revertAssumed,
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
export const formatPayoffGoalMonth = (month: PayoffGoalMonth): string =>
  `${MONTH_NAMES[month.month - 1] ?? ""} ${month.year}`;

/** Formats whole pounds, hiding amounts where the person chose to. */
export type PayoffGoalPounds = (value: number) => string;

/**
 * Said under a mortgage's goal: the payment it shows can be above what the lender allows without
 * a charge. A fact, the same for every mortgage, never triggered by a figure (R4).
 */
export const PAYOFF_GOAL_MORTGAGE_NOTE =
  "Lenders often limit how much you can overpay each year, and some charge for paying off early.";

/** "Paid off by June 2027", or a plain title without a date. */
export function payoffGoalTitle(targetDate: string | null | undefined): string {
  const month = payoffGoalDateMonth(targetDate);
  return month ? `Paid off by ${formatPayoffGoalMonth(month)}` : "Paid off by";
}

/**
 * "June 2027" alone, for under a "Paid off by" section heading that already says the rest. Empty
 * without a date.
 */
export function payoffGoalMonthLabel(targetDate: string | null | undefined): string {
  const month = payoffGoalDateMonth(targetDate);
  return month ? formatPayoffGoalMonth(month) : "";
}

/**
 * What the goal takes, in one or two sentences: facts about the person's own figures, never an
 * instruction (R2), and the same whether the date is near or far (no judgement).
 */
export function payoffGoalLines(
  outcome: PayoffGoalOutcome,
  targetDate: string | null | undefined,
  pounds: PayoffGoalPounds,
): Array<string> {
  const month = payoffGoalDateMonth(targetDate);
  const when = month ? formatPayoffGoalMonth(month) : "then";
  switch (outcome.status) {
    case "paid-off":
      return ["Nothing is owed on this now."];
    case "no-date":
      return ["Set a month to see what it takes."];
    case "date-passed":
      return [`${when} has passed. Pick a later month to see what it takes.`];
    case "too-far":
      return [
        `This works out months up to ${PAYOFF_GOAL_MAX_MONTHS / 12} years ahead. Pick an earlier month to see what it takes.`,
      ];
    case "no-apr":
      return ["Add the interest rate to see the monthly payment it takes."];
    case "plan": {
      const interest = Math.round(outcome.interest);
      const span = `${outcome.months} ${outcome.months === 1 ? "month" : "months"}`;
      const lines = [
        interest > 0
          ? `To clear it by ${when}: about ${pounds(outcome.monthlyNeeded)} a month for ${span}, with about ${pounds(interest)} in interest.`
          : `To clear it by ${when}: about ${pounds(outcome.monthlyNeeded)} a month for ${span}.`,
      ];
      if (outcome.monthlyNow !== null) {
        if (outcome.extraNeeded !== null && outcome.extraNeeded > 0) {
          lines.push(
            `That is ${pounds(outcome.extraNeeded)} a month more than the ${pounds(Math.round(outcome.monthlyNow))} saved as your payment.`,
          );
        } else if (outcome.nowClearsBy) {
          lines.push(
            `Your saved payment of ${pounds(Math.round(outcome.monthlyNow))} clears it around ${formatPayoffGoalMonth(outcome.nowClearsBy)}.`,
          );
        }
        if (outcome.nowClearsBy === null) {
          lines.push(
            `At your saved payment it is not cleared within ${PAYOFF_GOAL_MAX_MONTHS / 12} years.`,
          );
        }
      }
      if (outcome.revertAssumed) {
        lines.push("This assumes a rate after the 0% deal ends, as none is saved.");
      }
      return lines;
    }
  }
}
