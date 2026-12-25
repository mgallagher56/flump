import { FIX_FIELDS } from "@flump/copy/accountForms";
import { PENSION_PAYMENT_FORM, pensionTopUpLine } from "@flump/copy/pensionPayments";
import { FREQUENCY_OPTIONS, RECORD_FORM } from "@flump/copy/selfAssessment";
import {
  getTaxYearForRecordDate,
  linkableAccountsFor,
  pensionPaymentWithTopUp,
} from "@flump/finance-engine/self-assessment";
import type { TaxAccount } from "@flump/finance-engine/self-assessment";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import type { TaxRecordValues } from "../../data/taxRecords";
import { amountProblem, amountProblemMessage } from "../../features/accounts/accountFormModel";
import {
  DATE_RANGE_ERROR,
  EARLIEST_RECORD_DATE,
  LATEST_RECORD_DATE,
} from "../../features/tax/recordDates";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DateField } from "../DateField/DateField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { SelectField } from "../SelectField/SelectField";
import type { TaxRecordDraft } from "../TaxRecordForm/TaxRecordForm";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./PensionPaymentForm.styles";

export interface PensionPaymentFormProps {
  mode: "add" | "edit";
  /** A tax record draft with the pension payment category. */
  initial: TaxRecordDraft;
  /** The person's accounts: a payment can be linked to a pension account. */
  accounts?: ReadonlyArray<TaxAccount>;
  /** A save or delete is running: the buttons say so and ignore presses. */
  saving?: boolean;
  /** What went wrong with the last save or delete. */
  error?: string | null;
  /** The connection dropped: what was typed stays, nothing is sent, and one line says so. */
  offline?: boolean;
  onSave: (values: TaxRecordValues) => void;
  /** Every press of Save, before the checks: the screen clears the last save's error. */
  onTry?: () => void;
  /** A Save refused for a field: the screen brings the top of the form into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Edit only: asks to delete the record (the screen confirms first). */
  onDelete?: () => void;
  /** Defaults to "pension-payment-form". */
  testID?: string;
}

const NOT_LINKED = "none";

const inRange = (iso: string) => iso >= EARLIEST_RECORD_DATE && iso <= LATEST_RECORD_DATE;

/**
 * Add or edit a payment into the person's own pension or SIPP, as web's `PensionPaymentDialog`. It
 * is a tax record like any other, so the screen saves it as one; this form asks only what such a
 * payment needs and shows the provider's top-up as the amount is typed.
 */
export function PensionPaymentForm({
  mode,
  initial,
  accounts = [],
  saving = false,
  error = null,
  offline = false,
  onSave,
  onTry,
  onInvalid,
  onCancel,
  onDelete,
  testID = "pension-payment-form",
}: PensionPaymentFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [draft, setDraft] = useState(initial);
  const [amountText, setAmountText] = useState(() =>
    initial.amount === null ? "" : String(initial.amount),
  );
  // The dates as the boxes read them: null while they do not make a real date.
  const [date, setDate] = useState<{ iso: string | null; blank: boolean }>({
    iso: initial.date || null,
    blank: initial.date === "",
  });
  const [end, setEnd] = useState<{ iso: string | null; blank: boolean }>({
    iso: initial.endDate || null,
    blank: initial.endDate === "",
  });
  const [tried, setTried] = useState(false);
  const set = <K extends keyof TaxRecordDraft>(key: K, value: TaxRecordDraft[K]) =>
    setDraft((d) => ({ ...d, [key]: value }));
  const oneOff = draft.frequency === "one-off";

  const pots = linkableAccountsFor(draft.source, accounts, draft.category);
  // An account the phone has not read is left as it was saved.
  const unread = draft.accountId !== null && !accounts.some((a) => a.id === draft.accountId);
  const accountId = unread || pots.some((a) => a.id === draft.accountId) ? draft.accountId : null;

  const typed = amountProblem(draft.amount, amountText);
  const amountError = typed
    ? amountProblemMessage(typed, false)
    : draft.amount === null || draft.amount <= 0
      ? RECORD_FORM.amountMissing
      : null;
  const dateError = date.blank
    ? RECORD_FORM.dateMissing
    : date.iso === null || !inRange(date.iso)
      ? DATE_RANGE_ERROR
      : null;
  const endDateError = !oneOff && !end.blank && end.iso === null ? DATE_RANGE_ERROR : null;
  const nameError = draft.name.trim() === "" ? RECORD_FORM.nameMissing : null;
  const invalid = amountError ?? dateError ?? endDateError ?? nameError;
  const shown = (message: string | null) => (tried ? message : null);

  const topUp =
    amountError === null && draft.amount !== null && date.iso !== null && inRange(date.iso)
      ? pensionTopUpLine(
          draft.amount,
          pensionPaymentWithTopUp(draft.amount, getTaxYearForRecordDate(date.iso)),
        )
      : null;

  const submit = () => {
    if (offline || saving) {
      return;
    }
    onTry?.();
    setTried(true);
    if (invalid !== null || draft.amount === null || date.iso === null) {
      onInvalid?.();
      return;
    }
    onSave({
      ...draft,
      name: draft.name.trim(),
      amount: draft.amount,
      date: date.iso,
      endDate: oneOff ? "" : (end.iso ?? ""),
      notes: draft.notes.trim(),
      accountId,
    });
  };

  const dateLabel = oneOff ? RECORD_FORM.date : RECORD_FORM.firstPayment;
  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {mode === "edit" ? PENSION_PAYMENT_FORM.editTitle : PENSION_PAYMENT_FORM.addTitle}
      </Text>
      <Text color="secondary">{PENSION_PAYMENT_FORM.description}</Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {tried && invalid !== null ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}
      <FormField
        label={PENSION_PAYMENT_FORM.amount}
        hint={oneOff ? PENSION_PAYMENT_FORM.amountHint : PENSION_PAYMENT_FORM.amountHintEach}
        error={shown(amountError)}
      >
        <CurrencyInput
          value={draft.amount}
          onValueChange={(amount, text) => {
            set("amount", amount);
            setAmountText(text);
          }}
          accessibilityLabel={PENSION_PAYMENT_FORM.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      {topUp ? (
        <Text accessibilityLiveRegion="polite" tabular testID={`${testID}-top-up`}>
          {topUp}
        </Text>
      ) : null}
      <OptionList
        label={RECORD_FORM.frequency}
        options={FREQUENCY_OPTIONS}
        value={draft.frequency}
        variant="segmented"
        onChange={(frequency) => set("frequency", frequency)}
        testID={`${testID}-frequency`}
      />
      <FormField label={dateLabel} error={shown(dateError)}>
        <DateField
          label={dateLabel}
          value={draft.date}
          clearable={false}
          onValueChange={setDate}
          testID={`${testID}-date`}
        />
      </FormField>
      {oneOff ? null : (
        <FormField
          label={RECORD_FORM.endDate}
          hint={RECORD_FORM.endDateHint}
          error={shown(endDateError)}
        >
          <DateField
            label={RECORD_FORM.endDate}
            value={draft.endDate}
            onValueChange={setEnd}
            testID={`${testID}-end-date`}
          />
        </FormField>
      )}
      {pots.length > 0 ? (
        <FormField label={PENSION_PAYMENT_FORM.account} hint={PENSION_PAYMENT_FORM.accountHint}>
          <SelectField
            label={PENSION_PAYMENT_FORM.account}
            options={[
              { value: NOT_LINKED, label: RECORD_FORM.notLinked },
              ...pots.map((a) => ({
                value: a.id,
                label: a.name?.trim() || RECORD_FORM.unnamedAccount,
              })),
            ]}
            value={accountId ?? NOT_LINKED}
            onChange={(id) => set("accountId", id === NOT_LINKED ? null : id)}
            testID={`${testID}-account`}
          />
        </FormField>
      ) : null}
      <FormField label={RECORD_FORM.name} error={shown(nameError)}>
        <TextField
          value={draft.name}
          onChangeText={(name) => set("name", name)}
          accessibilityLabel={RECORD_FORM.name}
          autoComplete="off"
          testID={`${testID}-name`}
        />
      </FormField>
      <View style={styles.actions}>
        <Button
          label={mode === "edit" ? RECORD_FORM.save : PENSION_PAYMENT_FORM.add}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={submit}
        />
        <Button
          label={RECORD_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
        {mode === "edit" && onDelete ? (
          <Button
            label={RECORD_FORM.delete}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-delete`}
            onPress={onDelete}
          />
        ) : null}
      </View>
    </View>
  );
}
