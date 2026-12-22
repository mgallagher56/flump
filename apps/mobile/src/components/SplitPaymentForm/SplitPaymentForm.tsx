import type { AddSplitPaymentRequest, SplitPersonDto } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  amountProblem,
  SPLIT_COST_FORM,
  SPLIT_PAYMENT_FORM as COPY,
  splitPersonName,
} from "@flump/copy/splitCosts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { createStyles } from "./SplitPaymentForm.styles";

/** What the form starts with: a line of the settling list, or two people and no amount. */
export interface SplitPaymentDraft {
  from: string;
  to: string;
  amount: number | null;
}

export interface SplitPaymentFormProps {
  initial: SplitPaymentDraft;
  people: ReadonlyArray<SplitPersonDto>;
  currency: string;
  /** Today in London, "YYYY-MM-DD". */
  todayIso: string;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onSave: (payment: Omit<AddSplitPaymentRequest, "id">) => void;
  /** Something is missing: the parent brings the line that says so into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "split-payment-form". */
  testID?: string;
}

/** Records money one person has given another. The amount can be changed, as people pay in parts. */
export function SplitPaymentForm({
  initial,
  people,
  currency,
  todayIso,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onInvalid,
  onCancel,
  testID = "split-payment-form",
}: SplitPaymentFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [from, setFrom] = useState(initial.from);
  const [to, setTo] = useState(initial.to);
  const [amount, setAmount] = useState(initial.amount);
  const [firstDate] = useState(todayIso);
  // "" while the three boxes do not make a real date.
  const [date, setDate] = useState(firstDate);
  const [tried, setTried] = useState(false);
  const options = people.map((p) => ({ value: p.id, label: splitPersonName(p) }));
  const amountLine = amountProblem(amount);
  const samePerson = from === to ? COPY.samePerson : undefined;
  const dateLine = date ? undefined : SPLIT_COST_FORM.dateMissing;
  const wrong = amountLine ?? samePerson ?? dateLine;

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (wrong || amount === null) {
      onInvalid?.();
      return;
    }
    onSave({ from, to, amount, date });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {COPY.title}
      </Text>
      <Text color="secondary">{COPY.description}</Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && wrong ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <FormField label={COPY.from}>
        <SelectField
          label={COPY.from}
          options={options}
          value={from}
          onChange={setFrom}
          testID={`${testID}-from`}
        />
      </FormField>
      <FormField label={COPY.to} error={tried ? samePerson : undefined}>
        <SelectField
          label={COPY.to}
          options={options}
          value={to}
          onChange={setTo}
          testID={`${testID}-to`}
        />
      </FormField>
      <FormField label={COPY.amount} error={tried ? amountLine : undefined}>
        <CurrencyInput
          value={amount}
          onValueChange={setAmount}
          currency={currency}
          accessibilityLabel={COPY.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <FormField label={COPY.date} error={tried ? dateLine : undefined}>
        <DateField
          label={COPY.date}
          value={firstDate}
          onValueChange={({ iso }) => setDate(iso ?? "")}
          testID={`${testID}-date`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={COPY.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        <Button
          label={COPY.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
