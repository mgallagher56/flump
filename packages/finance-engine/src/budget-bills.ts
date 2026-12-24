import type { BudgetEntryItem } from "./ai-context-pack.js";
import { addBudgetMonths, budgetLinesInMonth, budgetOneOffMonths } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import {
  budgetRowLanding,
  budgetRowMonthly,
  budgetRowWhole,
} from "./picture/selectors/budget-totals.js";

/** How many months the bills card looks over, this month included. */
export const BUDGET_BILLS_MONTHS = 12;

/** A bill in the month it lands. */
export interface BudgetBill {
  /** The line's id in the budget's rows. */
  id: string;
  name: string;
  /** What lands that month, in pounds at the person's share. */
  amount: number;
  oneOff: boolean;
}

export interface BudgetBills {
  /** The next 12 months that have a bill, soonest first, each with its bills in budget order. */
  months: Array<{ month: BudgetMonth; bills: Array<BudgetBill> }>;
  /** Pounds to set aside this month for the bills in `months`. One paid in one go is not in it. */
  monthly: number;
  /** Whole pounds, rounded up, to have put by already so the monthly amounts cover every bill in `months`; £0 when they do. */
  startingAmount: number;
  /** Yearly bills with no month picked, at a year's amount: counted as a twelfth each month. */
  noMonth: Array<{ id: string; name: string; amount: number }>;
}

const pounds = (amount: number) => Math.round(amount * 100) / 100;

const hasDueMonth = (row: BudgetEntryItem): boolean =>
  budgetOneOffMonths(row) !== null || (row.dueMonths ?? []).length > 0;

/** The next 12 months' yearly and one-off costs, from every line whatever its dates. */
export function selectBudgetBills(
  rows: ReadonlyArray<BudgetEntryItem>,
  month: BudgetMonth,
): BudgetBills {
  const costs = rows.filter((row) => !row.isIncome);
  const ahead = Array.from({ length: BUDGET_BILLS_MONTHS }, (_, step) =>
    addBudgetMonths(month, step),
  );
  const landing = costs.filter(
    (row) => hasDueMonth(row) && ahead.some((m) => budgetRowLanding(row, m) > 0),
  );
  let setAside = 0;
  let due = 0;
  let startingAmount = 0;
  const months: BudgetBills["months"] = [];
  for (const m of ahead) {
    setAside += budgetLinesInMonth(landing, m).reduce(
      (sum, row) => sum + budgetRowWhole(row) / (budgetOneOffMonths(row) ?? 12),
      0,
    );
    const bills = landing.flatMap((row) => {
      const amount = budgetRowLanding(row, m);
      due += amount;
      return amount > 0
        ? [{ id: row.id, name: row.name, amount: pounds(amount), oneOff: row.oneOff === true }]
        : [];
    });
    startingAmount = Math.max(startingAmount, Math.ceil(pounds(due - setAside)));
    if (bills.length > 0) {
      months.push({ month: m, bills });
    }
  }
  const running = budgetLinesInMonth(costs, month);
  return {
    months,
    monthly: pounds(
      budgetLinesInMonth(landing, month)
        .filter((row) => budgetOneOffMonths(row) !== 1)
        .reduce((sum, row) => sum + budgetRowMonthly(row), 0),
    ),
    startingAmount,
    noMonth: running
      .filter((row) => row.frequency === "annual" && !hasDueMonth(row) && budgetRowMonthly(row) > 0)
      .map((row) => ({ id: row.id, name: row.name, amount: pounds(budgetRowWhole(row)) })),
  };
}
