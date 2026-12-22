import { DATES } from "@flump/copy/budget";
import { budgetYearChoices, pickBudgetMonth } from "@flump/finance-engine/budget";
import type { BudgetMonth } from "@flump/finance-engine/budget";
import { useMemo } from "react";
import { View } from "react-native";
import { MONTH_NAMES } from "../../copy/payoffGoal";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { createStyles } from "./BudgetMonthField.styles";

export interface BudgetMonthFieldProps {
  label: string;
  /** What a screen reader calls it, where the label alone is said more than once. */
  name?: string;
  hint?: string;
  error?: string | null;
  /** "YYYY-MM", or null for none. */
  value: BudgetMonth | null;
  /** This month: a month picked first takes its next year from here. */
  today: BudgetMonth;
  /** The first line of the month list: "No month" where the field can stay empty. */
  emptyLabel: string;
  onChange: (value: BudgetMonth | null) => void;
  /** The month row is `<testID>-month` and the year row `<testID>-year`. */
  testID: string;
}

const MONTHS = MONTH_NAMES.map((label, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label,
}));

/**
 * A month and a year, each chosen from a list, as web's `BudgetMonthField`. Picking a month fills in
 * the year it next falls in, and clearing the month clears both, so half a date cannot be left
 * behind.
 */
export function BudgetMonthField({
  label,
  name = label,
  hint,
  error,
  value,
  today,
  emptyLabel,
  onChange,
  testID,
}: BudgetMonthFieldProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const month = value?.slice(5) ?? "";
  return (
    <FormField label={label} hint={hint} error={error} testID={testID}>
      <View style={styles.lists}>
        <SelectField
          label={`${name}, ${DATES.month.toLowerCase()}`}
          options={[{ value: "", label: emptyLabel }, ...MONTHS]}
          value={month}
          onChange={(next) => onChange(next ? pickBudgetMonth(next, value, today) : null)}
          testID={`${testID}-month`}
        />
        {value === null ? null : (
          <SelectField
            label={`${name}, ${DATES.year.toLowerCase()}`}
            options={budgetYearChoices(value, today).map((year) => ({ value: year, label: year }))}
            value={value.slice(0, 4)}
            onChange={(year) => onChange(`${year}-${month}`)}
            testID={`${testID}-year`}
          />
        )}
      </View>
    </FormField>
  );
}
