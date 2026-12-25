import { addBudgetMonths, budgetLinesInMonth } from "../budget-dates.js";
import type { BudgetMonth } from "../budget-dates.js";
import { budgetRowLanding, SAVINGS_CATEGORY } from "../picture/selectors/budget-totals.js";
import { YEAR_PLAN_MONTHS } from "../year-plan.js";
import type { YearPlanFacts } from "../year-plan.js";
import { emptyChart, sumOf } from "./types.js";
import type { HomeChartEmpty, HomeChartResult } from "./types.js";

interface BillInMonth {
  name: string;
  amount: number;
  isOneOff: boolean;
}

export interface BillMonth {
  month: BudgetMonth;
  amount: number;
  /** Largest first. */
  bills: Array<BillInMonth>;
}

export interface BillMonthsFigures extends HomeChartResult<"billMonths"> {
  /** The next 12 months, this one first. */
  months: Array<BillMonth>;
  total: number;
}

/**
 * The yearly and one-off bills in the next 12 months, each in the month it is due. Read from the
 * budget's own lines and not from the year plan's months, which are empty while any line, such as
 * pay with no salary saved, has no figure.
 */
export function billsByMonth({
  lines,
  thisMonth,
}: Pick<YearPlanFacts, "lines" | "thisMonth">): Array<BillMonth> {
  return Array.from({ length: YEAR_PLAN_MONTHS }, (_, i): BillMonth => {
    const month = addBudgetMonths(thisMonth, i);
    const bills = budgetLinesInMonth(lines, month)
      .flatMap((row): Array<BillInMonth> => {
        const isBill = !row.isIncome && !row.notSet && row.category !== SAVINGS_CATEGORY;
        const lands = row.oneOff || row.dueMonths?.length;
        const amount = isBill && lands ? sumOf([budgetRowLanding(row, month)]) : 0;
        return amount > 0 ? [{ name: row.name, amount, isOneOff: row.oneOff === true }] : [];
      })
      .sort((a, b) => b.amount - a.amount);
    return { month, amount: sumOf(bills.map(({ amount }) => amount)), bills };
  });
}

export function selectBillMonths(facts: YearPlanFacts): BillMonthsFigures | HomeChartEmpty {
  const months = billsByMonth(facts);
  const total = sumOf(months.map(({ amount }) => amount));
  return total > 0 ? { kind: "billMonths", parts: [], months, total } : emptyChart("yearlyBills");
}
