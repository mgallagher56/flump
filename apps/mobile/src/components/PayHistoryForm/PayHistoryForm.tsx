import {
  monthNeededLabel,
  PAY_HISTORY,
  PAY_HISTORY_FORM as COPY,
  PAY_KIND_OPTIONS,
  PAY_MONTH_PROBLEMS,
  payWithUnit,
} from "@flump/copy/payHistory";
import {
  MAX_HOURLY_RATE,
  pastMonthYears,
  payMonthProblem,
  pickPastMonth,
  withMonthGiven,
} from "@flump/finance-engine/pay";
import type { PayHistoryPage, PayHistoryRow, PayKind, SavedPay } from "@flump/finance-engine/pay";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { MonthYearField } from "../MonthYearField/MonthYearField";
import { OptionList } from "../OptionList/OptionList";
import { Text } from "../Text/Text";
import { createStyles } from "./PayHistoryForm.styles";

/** The most a salary or a month's take-home can be. */
const MAX_PAY = 100_000_000;

export interface PayHistoryAnswer {
  pay: SavedPay;
  month: string;
  /** The month for `page.monthNeeded`, when it was asked. */
  neededMonth: string | null;
}

export interface PayHistoryFormProps {
  /** The row to change, or "new" for earlier pay. */
  target: PayHistoryRow | "new";
  page: PayHistoryPage;
  /** "YYYY-MM". */
  thisMonth: string;
  /** False outside the UK, where the only pay kept is the typed take-home. */
  ukRules: boolean;
  saving?: boolean;
  /** What went wrong with the last save. */
  error?: string | null;
  onSave: (answer: PayHistoryAnswer) => void;
  onRemove: (row: PayHistoryRow) => void;
  onCancel: () => void;
  testID?: string;
}

function problemOf(value: string | null, over: Parameters<typeof payMonthProblem>[1]) {
  const problem = payMonthProblem(value, over);
  return problem ? PAY_MONTH_PROBLEMS[problem] : null;
}

/** Web's `PayHistoryDialog`: adds earlier pay, or changes a saved one. The pay held now takes only its month. */
export function PayHistoryForm({
  target,
  page,
  thisMonth,
  ukRules,
  saving = false,
  error = null,
  onSave,
  onRemove,
  onCancel,
  testID = "pay-history-form",
}: PayHistoryFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const row = target === "new" ? null : target;
  const current = row?.current ?? false;
  const needed = row ? null : page.monthNeeded;
  const [neededMonth, setNeededMonth] = useState<string | null>(null);
  const [kind, setKind] = useState<PayKind>(
    row?.kind ?? (ukRules ? (page.now?.pay.kind ?? "salary") : "take_home"),
  );
  const [amount, setAmount] = useState<number | null>(row?.amount ?? null);
  const [month, setMonth] = useState<string | null>(row?.startMonth ?? null);
  const [tried, setTried] = useState<{ month: string | null; needed: string | null } | null>(null);

  const neededLine = needed
    ? problemOf(neededMonth, {
        rows: page.rows,
        id: needed.id,
        current: needed.current,
        thisMonth,
      })
    : null;
  const monthLine = problemOf(month, {
    rows: needed ? withMonthGiven(page.rows, needed, neededMonth) : page.rows,
    id: row?.id ?? null,
    current,
    thisMonth,
  });
  const amountLine =
    amount === null || amount <= 0
      ? COPY.amountMissing
      : amount > (kind === "hourly" ? MAX_HOURLY_RATE : MAX_PAY)
        ? COPY.amountTooHigh
        : null;
  const submit = () => {
    setTried({ month, needed: neededMonth });
    if (neededLine || monthLine || amountLine || month === null || amount === null) {
      return;
    }
    onSave({ pay: { kind, amount }, month, neededMonth });
  };
  const years = pastMonthYears(thisMonth);
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {row ? (current ? COPY.monthTitle : COPY.editTitle) : PAY_HISTORY.add}
      </Text>
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {row && current ? (
        <Text color="secondary" tabular>
          {`${payWithUnit(row)}. ${COPY.currentNote}`}
        </Text>
      ) : null}
      {needed ? (
        <MonthYearField
          label={monthNeededLabel(needed)}
          error={tried?.needed === neededMonth ? neededLine : null}
          value={neededMonth}
          years={years}
          pick={(next) => pickPastMonth(next, neededMonth, thisMonth)}
          emptyLabel={COPY.chooseMonth}
          onChange={setNeededMonth}
          testID={`${testID}-needed`}
        />
      ) : null}
      {current ? null : (
        <>
          {ukRules ? (
            <OptionList
              label={COPY.kind}
              options={PAY_KIND_OPTIONS}
              value={kind}
              onChange={setKind}
              testID={`${testID}-kind`}
            />
          ) : null}
          <FormField label={COPY.amount[kind]} error={tried ? amountLine : null}>
            <CurrencyInput
              value={amount}
              onValueChange={setAmount}
              accessibilityLabel={COPY.amount[kind]}
              testID={`${testID}-amount`}
            />
          </FormField>
        </>
      )}
      <MonthYearField
        label={COPY.paidFrom}
        error={tried?.month === month ? monthLine : null}
        value={month}
        years={years}
        pick={(next) => pickPastMonth(next, month, thisMonth)}
        emptyLabel={COPY.chooseMonth}
        onChange={setMonth}
        testID={testID}
      />
      <View style={styles.actions}>
        <Button label={COPY.save} pending={saving} testID={`${testID}-save`} onPress={submit} />
        <Button
          label={COPY.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
        {row && !current ? (
          <Button
            label={COPY.remove}
            variant="dangerSubtle"
            disabled={saving}
            testID={`${testID}-remove`}
            onPress={() => onRemove(row)}
          />
        ) : null}
      </View>
    </View>
  );
}
