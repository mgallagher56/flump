/**
 * What the form for a budget line's dates decides, the same on web and phone: what is wrong with
 * what has been filled in so far, and the years a month can be picked in.
 */
import { budgetDatesProblem } from "./budget-dates.js";
import type { BudgetAmountChange, BudgetDatesProblem, BudgetMonth } from "./budget-dates.js";

/** The dates as a line saves them: every part said, so a cleared one is cleared. */
export interface BudgetDatesValues {
  startMonth: BudgetMonth | null;
  endMonth: BudgetMonth | null;
  amountChanges: Array<BudgetAmountChange>;
}

export const NO_BUDGET_DATES: BudgetDatesValues = {
  startMonth: null,
  endMonth: null,
  amountChanges: [],
};

/** A change of amount while it is being filled in. */
export interface BudgetChangeDraft {
  key: number;
  month: BudgetMonth | null;
  amount: number | null;
}

export interface BudgetDatesDraftProblems {
  /** About the first and last month together, said on the last month. */
  end: BudgetDatesProblem | null;
  /** By the draft's key: a change whose month is missing or cannot be used. */
  months: ReadonlyMap<number, BudgetDatesProblem>;
  /** The keys of the changes with no amount. */
  amounts: ReadonlySet<number>;
}

/** What stops the dates from being saved, each by its own field, by the one rule the API uses. */
export function budgetDatesDraftProblems(
  startMonth: BudgetMonth | null,
  endMonth: BudgetMonth | null,
  drafts: ReadonlyArray<BudgetChangeDraft>,
): BudgetDatesDraftProblems {
  const months = new Map<number, BudgetDatesProblem>();
  const amounts = new Set<number>();
  const end = budgetDatesProblem({ startMonth, endMonth });
  // The range's own problem is said once, on the last month.
  const range = end ? {} : { startMonth, endMonth };
  const seen: Array<BudgetAmountChange> = [];
  for (const { key, month, amount } of drafts) {
    if (amount === null) {
      amounts.add(key);
    }
    if (month === null) {
      months.set(key, "month");
      continue;
    }
    const problem = budgetDatesProblem({
      ...range,
      amountChanges: [...seen, { month, amount: amount ?? 0 }],
    });
    if (problem) {
      months.set(key, problem);
    } else {
      seen.push({ month, amount: amount ?? 0 });
    }
  }
  return { end, months, amounts };
}

/** The first field with a problem, in the order the form shows them, or null when there is none. */
export function firstBudgetDatesProblem(
  problems: BudgetDatesDraftProblems,
  drafts: ReadonlyArray<BudgetChangeDraft>,
): { field: "end" } | { field: "month" | "amount"; key: number } | null {
  if (problems.end) {
    return { field: "end" };
  }
  for (const { key } of drafts) {
    if (problems.months.has(key)) {
      return { field: "month", key };
    }
    if (problems.amounts.has(key)) {
      return { field: "amount", key };
    }
  }
  return null;
}

/** How far ahead a month can be picked: past the longest child or loan cost a budget holds. */
const YEARS_AHEAD = 30;
/** How far back, for a line that has already started, changed or ended. */
const YEARS_BACK = 10;

/** The years offered beside a month, always with the saved one in. */
export function budgetYearChoices(value: BudgetMonth | null, today: BudgetMonth): Array<string> {
  const thisYear = Number(today.slice(0, 4));
  const saved = value === null ? thisYear : Number(value.slice(0, 4));
  const first = Math.min(thisYear - YEARS_BACK, saved);
  const last = Math.max(thisYear + YEARS_AHEAD, saved);
  return Array.from({ length: last - first + 1 }, (_, index) => String(first + index));
}

/**
 * A month ("03") picked in the list: with the year already there, else the year it next falls in,
 * so half a date cannot be left behind. A date that is not past never turns into a past one.
 */
export function pickBudgetMonth(
  month: string,
  value: BudgetMonth | null,
  today: BudgetMonth,
): BudgetMonth {
  const year = (value ?? today).slice(0, 4);
  const picked = `${year}-${month}`;
  const turnsPast = picked < today && (value ?? today) >= today;
  return turnsPast ? `${Number(year) + 1}-${month}` : picked;
}
