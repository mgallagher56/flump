import { budgetYearChoices, pickBudgetMonth } from "@flump/finance-engine/budget";
import type { BudgetMonth } from "@flump/finance-engine/budget";
import { MonthYearField } from "../MonthYearField/MonthYearField";
import type { MonthYearFieldProps } from "../MonthYearField/MonthYearField";

export interface BudgetMonthFieldProps extends Omit<MonthYearFieldProps, "years" | "pick"> {
  value: BudgetMonth | null;
  /** This month: a month picked first takes its next year from here. */
  today: BudgetMonth;
  ahead?: boolean;
}

/** A month in the plan, as web's `BudgetMonthField`: picking one fills in the year it next falls in. */
export const BudgetMonthField = ({ value, today, ahead, ...field }: BudgetMonthFieldProps) => (
  <MonthYearField
    {...field}
    value={value}
    years={budgetYearChoices(value, today)}
    pick={(month) => pickBudgetMonth(month, value, today, ahead)}
  />
);
