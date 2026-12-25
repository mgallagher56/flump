import type { BudgetMonth } from "./budget-dates.js";
import type { PlanAddedLine, PlanLineRef } from "./plan-change.js";

/** A budget line picked in a form. */
export interface PickedLine {
  ref: PlanLineRef;
  name: string;
}

/** The months a change runs. `to` is null while it carries on. */
export interface DraftMonths {
  from: BudgetMonth | null;
  to: BudgetMonth | null;
}

export const isPositive = (amount: number | null): amount is number =>
  amount !== null && Number.isFinite(amount) && amount > 0;

export const isZeroOrMore = (amount: number | null): amount is number =>
  amount !== null && Number.isFinite(amount) && amount >= 0;

/** A cost paid each month until told otherwise: `over` says what makes this one different. */
export const spendingLine = (
  over: Pick<PlanAddedLine, "id" | "name" | "amount" | "startMonth" | "endMonth"> &
    Partial<PlanAddedLine>,
): PlanAddedLine => ({
  kind: "add",
  category: "expenses",
  isIncome: false,
  isEssential: false,
  frequency: "monthly",
  ...over,
});

/** Whether a line is one a move can stop: the home itself and its bills. */
export const isHomeLine = (line: { isIncome: boolean; category: string }): boolean =>
  !line.isIncome && (line.category === "housing" || line.category === "bills");
