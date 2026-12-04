import { holdAtLimit } from "@flump/finance-engine/calculators";
import type { ToolLimit } from "@flump/finance-engine/calculators";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider";
import { CurrencyInput } from "../CurrencyInput";
import { FormField } from "../FormField";
import { PercentInput } from "../PercentInput";
import { WholeNumberInput } from "../WholeNumberInput";
import { createStyles } from "./ToolInputs.styles";

/** One typed input of a calculator, with the engine's limit for it. */
export interface ToolField<K extends string = string> {
  readonly key: K;
  readonly label: string;
  readonly hint?: string;
  /** Pounds, a percentage, or a whole number (months, years). */
  readonly kind: "money" | "percent" | "whole";
  /** Decimal places a percentage takes (web's slider `fractionDigits`). Defaults to 2. */
  readonly decimals?: number;
  /** The engine's range for this input (`*_LIMITS`). */
  readonly limit: ToolLimit;
  /** The value as typed, or null while blank. Blank is never 0 on screen. */
  readonly value: number | null;
}

export interface ToolInputsProps<K extends string = string> {
  fields: ReadonlyArray<ToolField<K>>;
  /** Called with the typed value held inside its limit, or null while blank. */
  onChange: (key: K, value: number | null) => void;
  /** Each field's test id is `<testID>-<key>`. Defaults to "tool-inputs". */
  testID?: string;
}

/**
 * A calculator's typed inputs (E12 S14 ruling 8): a field per engine limit in place of web's
 * sliders. A value above the limit is held at the limit (the engine's `holdAtLimit`), as S11 and
 * S12's what-ifs; a blank field stays blank and the engine reads it as 0. It reads and writes the
 * tool's own state only: nothing is saved or sent.
 */
export function ToolInputs<K extends string>({
  fields,
  onChange,
  testID = "tool-inputs",
}: ToolInputsProps<K>) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      {fields.map((field) => {
        const change = (value: number | null) =>
          onChange(field.key, value === null ? null : holdAtLimit(value, field.limit));
        const common = {
          value: field.value,
          onValueChange: change,
          accessibilityLabel: field.label,
          accessibilityHint: field.hint,
          testID: `${testID}-${field.key}`,
        };
        return (
          <FormField key={field.key} label={field.label} hint={field.hint}>
            {field.kind === "money" ? (
              <CurrencyInput {...common} />
            ) : field.kind === "percent" ? (
              <PercentInput {...common} decimals={field.decimals ?? 2} />
            ) : (
              <WholeNumberInput {...common} />
            )}
          </FormField>
        );
      })}
    </View>
  );
}
