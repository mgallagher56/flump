import { budgetYearChoices, pickBudgetMonth } from "@flump/finance-engine";
import type { BudgetMonth } from "@flump/finance-engine";
import type { FC } from "react";
import { MonthYearField } from "~/components/forms/MonthYearField/MonthYearField";
import type { MonthYearFieldProps } from "~/components/forms/MonthYearField/MonthYearField";

export interface BudgetMonthFieldProps extends Omit<MonthYearFieldProps, "years" | "pick"> {
  value: BudgetMonth | null;
  /** This month: a month picked first takes its next year from here. */
  today: BudgetMonth;
}

/** A budget line's month: one picked first falls in the year it next comes round. */
export const BudgetMonthField: FC<BudgetMonthFieldProps> = ({ today, value, ...field }) => (
  <MonthYearField
    {...field}
    pick={(month) => pickBudgetMonth(month, value, today)}
    value={value}
    years={budgetYearChoices(value, today)}
  />
);
