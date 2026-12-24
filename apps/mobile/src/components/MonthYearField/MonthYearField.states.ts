import { PAY_HISTORY_FORM } from "@flump/copy/payHistory";
import type { MonthYearFieldProps } from "./MonthYearField";

const base = {
  label: PAY_HISTORY_FORM.paidFrom,
  emptyLabel: PAY_HISTORY_FORM.chooseMonth,
  years: ["2026", "2025", "2024"],
  pick: (month: string) => `2026-${month}`,
  onChange: () => undefined,
  testID: "month-year",
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const monthYearFieldStates = {
  empty: { ...base, value: null },
  picked: { ...base, value: "2025-04" },
  wrong: { ...base, value: null, error: "Choose a month." },
} satisfies Record<string, MonthYearFieldProps>;
