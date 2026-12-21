import { PAY_CHANGE, PAY_PART_LABELS } from "@flump/copy/pay";
import { PAY_CHANGE_MAX } from "@flump/finance-engine/pay";
import type { PayChange } from "@flump/finance-engine/pay";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { formatSignedPounds, Money, spokenPounds } from "../Money/Money";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { Text } from "../Text/Text";
import { unreadableError, useUnreadable } from "../ToolInputs/ToolInputs";
import { createStyles } from "./PayChangeTool.styles";

/** The deductions in the order web lists them; pay before tax comes first, take-home pay last. */
const DEDUCTIONS = ["incomeTax", "nationalInsurance", "pension", "studentLoan"] as const;

export interface PayChangeToolProps {
  /** The change in pay being tried, before tax, in pounds a year (below £0 for less); null while blank. */
  change: number | null;
  /** The lowest change for the saved salary (the engine's `payChangeMin`). */
  min: number;
  /** The engine's `selectPayChange` for the change, worked out by the caller; null for no change. */
  payChange: PayChange | null;
  /** Called with the typed change, or null while blank; held inside `min` and £50,000 on blur. */
  onChangeChange: (value: number | null) => void;
  /** Defaults to "pay-change". */
  testID?: string;
}

/** A minus typed alone, hyphen or true minus, with or without a currency sign. */
const LONE_MINUS = /^\s*\p{Sc}?\s*[-\u2212]\s*\p{Sc}?\s*$/u;

/** "+£283", read as "plus £283". */
const signedRow = (id: string, label: string, value: number, total?: boolean) => ({
  id,
  label,
  total,
  figure: formatSignedPounds(value),
  spoken: spokenPounds(value, true),
});

/**
 * Web's "Change your pay": one input and one outcome, with a typed amount in place of web's
 * slider (a minus for less pay), then what changes each month from the engine's parts. The
 * outcome is the engine's (`selectPayChange`), shown with its sign ("+£283 a month") and read as
 * one item with its label. On a wide page the input sits beside the outcome (web's split). It holds
 * scenario state only: nothing here is saved or sent.
 */
export function PayChangeTool({
  change,
  min,
  payChange,
  onChangeChange,
  testID = "pay-change",
}: PayChangeToolProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const unreadable = useUnreadable({ change });
  const monthly = payChange?.monthly ?? 0;
  const read = unreadable.read("change", (value: number | null) => onChangeChange(value));
  const rows = payChange
    ? [
        signedRow("payBeforeTax", PAY_CHANGE.payBeforeTax, payChange.payBeforeTax),
        ...DEDUCTIONS.flatMap((k) =>
          payChange.parts[k] === 0 ? [] : [signedRow(k, PAY_PART_LABELS[k], payChange.parts[k])],
        ),
        signedRow("takeHome", PAY_PART_LABELS.takeHome, payChange.parts.takeHome, true),
      ]
    : [];
  // Web's `PayChangeTool` split: the input on the left, the outcome and its parts on the right on
  // a wide page; stacked 16 apart, as before, anywhere else. One tree, so the field keeps its words.
  const controls = (
    <FormField
      label={PAY_CHANGE.label}
      hint={PAY_CHANGE.hint}
      error={unreadable.has("change") ? unreadableError("money") : null}
    >
      <CurrencyInput
        value={change}
        allowNegative
        // Held inside the range once focus leaves, never mid-typing: the engine holds the
        // figure it works out meanwhile (`selectPayChange`), and the outcome says so.
        holdOnBlur={(value) => Math.min(PAY_CHANGE_MAX, Math.max(min, value))}
        onValueChange={(value, text) => {
          // A lone minus is a fall on its way, not words that cannot be read.
          if (LONE_MINUS.test(text)) {
            return;
          }
          read(value, text);
        }}
        accessibilityLabel={PAY_CHANGE.label}
        testID={`${testID}-amount`}
      />
    </FormField>
  );
  const results = (
    <>
      <View
        accessible
        accessibilityLabel={`${PAY_CHANGE.result}, ${spokenPounds(monthly, true)} ${PAY_CHANGE.unit}`}
        style={styles.result}
        testID={`${testID}-outcome`}
      >
        <Text textStyle="label.md" color="secondary">
          {PAY_CHANGE.result}
        </Text>
        <View style={styles.figure}>
          <Money value={monthly} size="kpi" signed testID={`${testID}-figure`} />
          <Text color="secondary">{PAY_CHANGE.unit}</Text>
        </View>
      </View>
      {rows.length > 0 ? (
        <DataList
          caption={PAY_CHANGE.partsHeading}
          captionHeading
          rows={rows}
          testID={`${testID}-parts`}
        />
      ) : null}
    </>
  );
  return <SimulatorSplitLayout controls={controls} results={results} testID={testID} />;
}
