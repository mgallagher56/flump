import { NO_BUDGET_DATES } from "./budget-dates-form.js";
import type { BudgetDatesValues } from "./budget-dates-form.js";
import type { BudgetBillFields, BudgetLineDates, BudgetMonth } from "./budget-dates.js";

type SavedFrequency = "monthly" | "annual" | "weekly";

/** What "How often" offers: a line that happens once is saved as yearly with its own mark. */
export type BudgetFrequencyChoice = SavedFrequency | "once";

/** The choice a line shows in "How often". */
export function budgetFrequencyChoice(
  line: BudgetBillFields & { frequency: SavedFrequency },
): BudgetFrequencyChoice {
  return line.oneOff ? "once" : line.frequency;
}

/** What to save when a line's "How often" changes to one of the repeating choices. */
export function repeatingLineUpdate(
  line: BudgetBillFields,
  frequency: SavedFrequency,
): { frequency: SavedFrequency; oneOff?: false; startMonth?: null; endMonth?: null } {
  return line.oneOff
    ? { frequency, oneOff: false, startMonth: null, endMonth: null }
    : { frequency };
}

/** A line that happens once while it is being filled in. */
export interface OneOffDraft {
  amount: number | null;
  dueMonth: BudgetMonth | null;
  /** The first month to set money aside. Not asked for money in, which counts in the month it arrives. */
  fromMonth: BudgetMonth | null;
}

export type OneOffDraftProblem = "amount" | "dueMonth" | "fromMonth" | "fromAfterDue";

/** Everything that stops a one-off from being saved, in the order the form shows its fields. */
export function oneOffDraftProblems(
  draft: OneOffDraft,
  isIncome: boolean,
): Array<OneOffDraftProblem> {
  const { amount, dueMonth, fromMonth } = draft;
  const problems: Array<OneOffDraftProblem> = [];
  if (amount === null || !(amount > 0)) {
    problems.push("amount");
  }
  if (dueMonth === null) {
    problems.push("dueMonth");
  }
  if (!isIncome && fromMonth === null) {
    problems.push("fromMonth");
  } else if (!isIncome && fromMonth !== null && dueMonth !== null && fromMonth > dueMonth) {
    problems.push("fromAfterDue");
  }
  return problems;
}

/** The fields that save a line as a one-off. */
export interface OneOffValues extends BudgetDatesValues {
  amount: number;
  frequency: "annual";
  dueMonths: Array<number>;
  oneOff: true;
}

/** The one-off a filled-in draft saves, or null while something is missing. */
export function oneOffFromDraft(draft: OneOffDraft, isIncome: boolean): OneOffValues | null {
  const { amount, dueMonth, fromMonth } = draft;
  if (oneOffDraftProblems(draft, isIncome).length > 0 || amount === null) {
    return null;
  }
  return {
    ...NO_BUDGET_DATES,
    amount,
    frequency: "annual",
    dueMonths: [],
    oneOff: true,
    startMonth: isIncome ? dueMonth : fromMonth,
    endMonth: dueMonth,
  };
}

/** What the form starts from: a saved one-off as it is, any other line set aside from this month. */
export function oneOffDraftFor(
  line: BudgetBillFields & Pick<BudgetLineDates, "startMonth" | "endMonth">,
  amount: number | null,
  today: BudgetMonth,
): OneOffDraft {
  return {
    amount: amount !== null && amount > 0 ? amount : null,
    dueMonth: line.oneOff ? (line.endMonth ?? null) : null,
    fromMonth: line.oneOff ? (line.startMonth ?? null) : today,
  };
}

/** The months with one pressed: put in, or taken out when it was in, always in calendar order. */
export function toggleDueMonth(months: ReadonlyArray<number>, month: number): Array<number> {
  return months.includes(month)
    ? months.filter((m) => m !== month)
    : [...months, month].sort((a, b) => a - b);
}
