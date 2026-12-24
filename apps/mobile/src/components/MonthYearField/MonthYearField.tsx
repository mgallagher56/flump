import { DATES } from "@flump/copy/budget";
import { useMemo } from "react";
import { View } from "react-native";
import { MONTH_NAMES } from "../../copy/payoffGoal";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { FormField } from "../FormField/FormField";
import { SelectField } from "../SelectField/SelectField";
import { createStyles } from "./MonthYearField.styles";

export interface MonthYearFieldProps {
  label: string;
  /** What a screen reader calls it, where the label alone is said more than once. */
  name?: string;
  hint?: string;
  error?: string | null;
  /** "YYYY-MM", or null for none. */
  value: string | null;
  years: ReadonlyArray<string>;
  /** The whole month for one picked in the list ("03"), with the year it falls in. */
  pick: (month: string) => string;
  /** The first line of the month list: "No month" where the field can stay empty. */
  emptyLabel: string;
  onChange: (value: string | null) => void;
  /** The month row is `<testID>-month` and the year row `<testID>-year`. */
  testID: string;
}

const MONTHS = MONTH_NAMES.map((label, index) => ({
  value: String(index + 1).padStart(2, "0"),
  label,
}));

/**
 * A month and a year, each chosen from a list, as web's `MonthYearField`. Clearing the month clears
 * both, so half a date cannot be left behind.
 */
export function MonthYearField({
  label,
  name = label,
  hint,
  error,
  value,
  years,
  pick,
  emptyLabel,
  onChange,
  testID,
}: MonthYearFieldProps) {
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
          onChange={(next) => onChange(next ? pick(next) : null)}
          testID={`${testID}-month`}
        />
        {value === null ? null : (
          <SelectField
            label={`${name}, ${DATES.year.toLowerCase()}`}
            options={years.map((year) => ({ value: year, label: year }))}
            value={value.slice(0, 4)}
            onChange={(year) => onChange(`${year}-${month}`)}
            testID={`${testID}-year`}
          />
        )}
      </View>
    </FormField>
  );
}
