import type { BusinessCostDto, SaveBusinessCostRequest } from "@flump/api-contract";
import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  BUSINESS_COST_FORM as COPY,
  BUSINESS_FREQUENCY,
  BUSINESS_STATUS,
} from "@flump/copy/business";
import { SPLIT_COST_FORM as PRICE } from "@flump/copy/splitCosts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyFields } from "../CurrencyFields/CurrencyFields";
import { usePrice } from "../CurrencyFields/usePrice";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BusinessCostForm.styles";

export interface BusinessCostFormProps {
  /** The cost to change, or null for a new one. */
  cost: BusinessCostDto | null;
  /** The person's own currency. */
  currency: string;
  /** The connection dropped with the form open: it stays, and saves once Flump answers. */
  offline?: boolean;
  saving?: boolean;
  error?: string | null;
  onSave: (cost: SaveBusinessCostRequest) => void;
  onDelete: () => void;
  /** Something is missing: the parent brings the line that says so into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Defaults to "business-cost-form". */
  testID?: string;
}

type Frequency = SaveBusinessCostRequest["frequency"];
const FREQUENCIES: ReadonlyArray<Frequency> = ["monthly", "yearly", "once", "as-you-go"];
const FREQUENCY_OPTIONS = FREQUENCIES.map((value) => ({ value, label: BUSINESS_FREQUENCY[value] }));
const STATUS_OPTIONS = (["active", "planned", "ended"] as const).map((value) => ({
  value,
  label: BUSINESS_STATUS[value],
}));

/**
 * Adds or changes a cost in a native sheet, as web's dialog. A name, an amount and Save are enough
 * for most.
 */
export function BusinessCostForm({
  cost,
  currency,
  offline = false,
  saving = false,
  error = null,
  onSave,
  onDelete,
  onInvalid,
  onCancel,
  testID = "business-cost-form",
}: BusinessCostFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [name, setName] = useState(cost?.name ?? "");
  const [paidTo, setPaidTo] = useState(cost?.paidTo ?? "");
  const [frequency, setFrequency] = useState<Frequency>(cost?.frequency ?? "monthly");
  const [status, setStatus] = useState(cost?.status ?? "active");
  const [firstDate] = useState(cost?.dueDate ?? "");
  // `iso` is null while the boxes do not make a real date.
  const [date, setDate] = useState({ iso: firstDate || null, blank: !firstDate });
  const [share, setShare] = useState<number | null>(cost?.sharePercent ?? null);
  const [notes, setNotes] = useState(cost?.notes ?? "");
  const [tried, setTried] = useState(false);
  const asYouGo = frequency === "as-you-go";
  const repeats = frequency === "monthly" || frequency === "yearly";
  const price = usePrice({ ownCurrency: currency, saved: cost, optional: asYouGo });

  const nameLine = name.trim() ? undefined : COPY.nameMissing;
  const dateLine = date.blank || date.iso ? undefined : COPY.dateWrong;
  const shareLine =
    share === null || (Number.isInteger(share) && share >= 1 && share <= 99)
      ? undefined
      : COPY.shareWrong;
  const ready = !nameLine && !dateLine && !shareLine && price.ready;
  const shown = (line: string | undefined) => (tried ? line : undefined);

  const submit = () => {
    if (saving || offline) {
      return;
    }
    setTried(true);
    if (!ready) {
      onInvalid?.();
      return;
    }
    onSave({
      name: name.trim(),
      paidTo: paidTo.trim() || null,
      amount: price.amount,
      original: price.original,
      frequency,
      status,
      dueDate: date.iso,
      sharePercent: share,
      notes: notes.trim() || null,
    });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {cost ? COPY.editTitle : COPY.addTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && !ready ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <FormField label={COPY.name} hint={COPY.nameHint} error={shown(nameLine)}>
        <TextField
          value={name}
          onChangeText={setName}
          accessibilityLabel={COPY.name}
          autoComplete="off"
          maxLength={120}
          testID={`${testID}-name`}
        />
      </FormField>
      <FormField
        label={PRICE.amount}
        hint={asYouGo ? COPY.amountOptional : undefined}
        error={shown(price.lines.asked)}
      >
        <CurrencyInput
          value={price.asked}
          onValueChange={price.setAsked}
          currency={price.currency}
          accessibilityLabel={PRICE.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <CurrencyFields price={price} shown={shown} chargedHint={COPY.chargedHint} testID={testID} />
      <FormField label={COPY.frequency}>
        <SelectField
          label={COPY.frequency}
          options={FREQUENCY_OPTIONS}
          value={frequency}
          onChange={setFrequency}
          testID={`${testID}-frequency`}
        />
      </FormField>
      <FormField
        label={COPY.date}
        hint={repeats ? COPY.dateRepeats : undefined}
        error={shown(dateLine)}
      >
        <DateField
          label={COPY.date}
          value={firstDate}
          onValueChange={setDate}
          clearable
          testID={`${testID}-date`}
        />
      </FormField>
      <OptionList
        label={COPY.status}
        options={STATUS_OPTIONS}
        value={status}
        onChange={setStatus}
        variant="segmented"
        testID={`${testID}-status`}
      />
      <FormField label={COPY.paidTo} hint={COPY.paidToHint}>
        <TextField
          value={paidTo}
          onChangeText={setPaidTo}
          accessibilityLabel={COPY.paidTo}
          autoComplete="off"
          maxLength={120}
          testID={`${testID}-paid-to`}
        />
      </FormField>
      <FormField label={COPY.share} hint={COPY.shareHint} error={shown(shareLine)}>
        <PercentInput
          value={share}
          onValueChange={setShare}
          accessibilityLabel={COPY.share}
          testID={`${testID}-share`}
        />
      </FormField>
      <FormField label={COPY.notes}>
        <TextField
          value={notes}
          onChangeText={setNotes}
          accessibilityLabel={COPY.notes}
          autoComplete="off"
          maxLength={2000}
          testID={`${testID}-notes`}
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
        {cost ? (
          <Button
            label={COPY.delete}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-delete`}
            onPress={onDelete}
          />
        ) : null}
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
