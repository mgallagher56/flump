import { budgetFiguresFromRows } from "./budget-page.js";
import type { BudgetPageRows } from "./budget-page.js";
import { selectSavingsTotals } from "./picture/selectors/savings-totals.js";
import type { YearPlanFacts } from "./year-plan.js";

/** The saved rows as a year plan reads them, with no savings figure where the person has no savings account. */
export function yearPlanFactsFromRows(rows: BudgetPageRows): YearPlanFacts {
  const { snapshot, month, figures } = budgetFiguresFromRows(rows);
  const savings = selectSavingsTotals(snapshot);
  return {
    lines: figures.linked.everyMonth,
    savings: savings.accountCount > 0 ? savings.balance : null,
    thisMonth: month,
  };
}
