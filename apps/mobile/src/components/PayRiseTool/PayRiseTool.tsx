import { useMemo } from "react";
import { View } from "react-native";
import { PAY_RISE } from "../../copy/pay";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { Money, spokenPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { unreadableError, useUnreadable } from "../ToolInputs/ToolInputs";
import { createStyles } from "./PayRiseTool.styles";

export interface PayRiseToolProps {
  /** The pay rise being tried, before tax, in pounds a year; null while blank. */
  salaryIncrease: number | null;
  /** The engine's change in monthly take-home for it (`selectPayRise`), worked out by the caller. */
  monthlyIncrease: number;
  onSalaryIncreaseChange: (value: number | null) => void;
  /** Defaults to "pay-rise". */
  testID?: string;
}

/**
 * Web's "A pay rise" (E12 S13): one input and one outcome, with a typed amount in place of web's
 * slider. The outcome is the engine's (`selectPayRise`), shown with its sign ("+£283 a month") and
 * read as one item with its label. It holds scenario state only: nothing here is saved or sent.
 */
export function PayRiseTool({
  salaryIncrease,
  monthlyIncrease,
  onSalaryIncreaseChange,
  testID = "pay-rise",
}: PayRiseToolProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const unreadable = useUnreadable({ salaryIncrease });
  return (
    <View style={styles.base} testID={testID}>
      <FormField
        label={PAY_RISE.label}
        error={unreadable.has("salaryIncrease") ? unreadableError("money") : null}
      >
        <CurrencyInput
          value={salaryIncrease}
          onValueChange={unreadable.read("salaryIncrease", (value) =>
            onSalaryIncreaseChange(value),
          )}
          accessibilityLabel={PAY_RISE.label}
          testID={`${testID}-amount`}
        />
      </FormField>
      <View
        accessible
        accessibilityLabel={`${PAY_RISE.result}, ${spokenPounds(monthlyIncrease, true)} ${PAY_RISE.unit}`}
        style={styles.result}
        testID={`${testID}-outcome`}
      >
        <Text textStyle="label.md" color="secondary">
          {PAY_RISE.result}
        </Text>
        <View style={styles.figure}>
          <Money value={monthlyIncrease} size="kpi" signed testID={`${testID}-figure`} />
          <Text color="secondary">{PAY_RISE.unit}</Text>
        </View>
      </View>
    </View>
  );
}
