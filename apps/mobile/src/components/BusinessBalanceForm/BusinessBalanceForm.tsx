import type { BusinessBalance } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import { BUSINESS_COST_FORM as COST_COPY } from "@flump/copy/business";
import { BUSINESS_BALANCE_FORM as COPY } from "@flump/copy/businessMoney";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { Text } from "../Text/Text";
import { createStyles } from "./BusinessBalanceForm.styles";

export interface BusinessBalanceFormProps {
  balance: BusinessBalance | null;
  currency: string;
  today: string;
  onSave: (balance: BusinessBalance | null) => void;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  /** Something is missing: the parent brings the line that says so into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  testID?: string;
}

export function BusinessBalanceForm({
  balance,
  currency,
  today,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onInvalid,
  onCancel,
  testID = "business-balance-form",
}: BusinessBalanceFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [amount, setAmount] = useState<number | null>(null);
  const [firstDate] = useState(today);
  const [date, setDate] = useState<string | null>(today);
  const [tried, setTried] = useState(false);

  const amountLine = amount === null ? COPY.amountMissing : undefined;
  const dateLine = date === null ? COPY.dateMissing : date > today ? COPY.dateAhead : undefined;
  const ready = !amountLine && !dateLine;
  const shown = (line: string | undefined) => (tried ? line : undefined);

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (!ready || amount === null || date === null) {
      onInvalid?.();
      return;
    }
    onSave({ amount, date });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {balance ? COPY.editTitle : COPY.addTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && !ready ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <FormField label={COPY.amount} hint={COPY.amountHint} error={shown(amountLine)}>
        <CurrencyInput
          allowNegative
          value={amount}
          onValueChange={setAmount}
          currency={currency}
          accessibilityLabel={COPY.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <FormField label={COPY.date} hint={COPY.dateHint} error={shown(dateLine)}>
        <DateField
          label={COPY.date}
          value={firstDate}
          onValueChange={({ iso }) => setDate(iso)}
          testID={`${testID}-date`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={COST_COPY.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-submit`}
          onPress={submit}
        />
        {balance ? (
          <Button
            label={COPY.remove}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-delete`}
            onPress={() => onSave(null)}
          />
        ) : null}
        <Button
          label={COST_COPY.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
