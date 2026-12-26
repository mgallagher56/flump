import type { BusinessMoneyInDto, SaveBusinessMoneyInRequest } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import { BUSINESS_COST_FORM as COST_COPY } from "@flump/copy/business";
import { BUSINESS_MONEY_FORM as COPY, BUSINESS_MONEY_KIND } from "@flump/copy/businessMoney";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BusinessMoneyInForm.styles";

export interface BusinessMoneyInFormProps {
  moneyIn: BusinessMoneyInDto | null;
  /** The person's own currency. */
  currency: string;
  today: string;
  onSave: (moneyIn: SaveBusinessMoneyInRequest) => void;
  onDelete: () => void;
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onInvalid?: () => void;
  onCancel: () => void;
  testID?: string;
}

const KINDS = (["sales", "owner", "other"] as const).map((value) => ({
  value,
  label: BUSINESS_MONEY_KIND[value],
}));

export function BusinessMoneyInForm({
  moneyIn,
  currency,
  today,
  onDelete,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onInvalid,
  onCancel,
  testID = "business-money-in-form",
}: BusinessMoneyInFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(moneyIn?.name ?? "");
  const [amount, setAmount] = useState(moneyIn?.amount ?? null);
  const [firstDate] = useState(moneyIn?.receivedOn ?? today);
  const [receivedOn, setReceivedOn] = useState<string | null>(firstDate);
  const [kind, setKind] = useState(moneyIn?.kind ?? "sales");
  const [notes, setNotes] = useState(moneyIn?.notes ?? "");
  const [tried, setTried] = useState(false);

  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const amountLine = amount !== null && amount > 0 ? undefined : COPY.amountMissing;
  const dateLine = receivedOn ? undefined : COPY.receivedOnMissing;
  const ready = !nameLine && !amountLine && !dateLine;
  const shown = (line: string | undefined) => (tried ? line : undefined);

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (!ready || amount === null || receivedOn === null) {
      onInvalid?.();
      return;
    }
    onSave({ name: name.trim(), amount, receivedOn, kind, notes: notes.trim() || null });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {moneyIn ? COPY.editTitle : COPY.addTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && !ready ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <FormField label={COPY.name} error={shown(nameLine)}>
        <TextField
          value={name}
          onChangeText={setName}
          accessibilityLabel={COPY.name}
          autoComplete="off"
          maxLength={120}
          testID={`${testID}-name`}
        />
      </FormField>
      <FormField label={COPY.amount} error={shown(amountLine)}>
        <CurrencyInput
          value={amount}
          onValueChange={setAmount}
          currency={currency}
          accessibilityLabel={COPY.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <FormField label={COPY.receivedOn} error={shown(dateLine)}>
        <DateField
          label={COPY.receivedOn}
          value={firstDate}
          onValueChange={({ iso }) => setReceivedOn(iso)}
          testID={`${testID}-date`}
        />
      </FormField>
      <OptionList
        label={COPY.kind}
        options={KINDS}
        value={kind}
        onChange={setKind}
        testID={`${testID}-kind`}
      />
      <FormField label={COST_COPY.notes}>
        <TextField
          value={notes}
          onChangeText={setNotes}
          accessibilityLabel={COST_COPY.notes}
          autoComplete="off"
          maxLength={2000}
          testID={`${testID}-notes`}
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
        {moneyIn ? (
          <Button
            label={COPY.delete}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-delete`}
            onPress={onDelete}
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
