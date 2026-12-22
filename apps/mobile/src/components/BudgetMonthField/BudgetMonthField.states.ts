import { DATES } from "@flump/copy/budget";
import type { BudgetMonthFieldProps } from "./BudgetMonthField";

const base = {
  label: DATES.starts,
  hint: DATES.startsInfo,
  emptyLabel: DATES.noMonth,
  today: "2026-12",
  onChange: () => undefined,
  testID: "month-field",
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const budgetMonthFieldStates = {
  empty: { ...base, value: null },
  picked: { ...base, value: "2027-09" },
  wrong: { ...base, value: "2027-09", error: "There is already a change in this month." },
} satisfies Record<string, BudgetMonthFieldProps>;
