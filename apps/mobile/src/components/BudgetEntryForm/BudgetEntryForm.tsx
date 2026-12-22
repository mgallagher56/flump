import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  addToLabel,
  budgetDatesText,
  categoryLabel,
  DATES,
  EDITOR,
  FREQUENCY_OPTIONS,
} from "@flump/copy/budget";
import {
  budgetAmountInMonth,
  budgetAmountUpdate,
  NO_BUDGET_DATES,
} from "@flump/finance-engine/budget";
import type { BudgetDatesValues, BudgetMonth } from "@flump/finance-engine/budget";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetDatesForm } from "../BudgetDatesForm/BudgetDatesForm";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BudgetEntryForm.styles";

type Frequency = (typeof FREQUENCY_OPTIONS)[number]["value"];

/** What the form edits, as saved. `amount` is null until one is typed: blank is never £0. */
export interface EntryValues {
  name: string;
  /** The entry's own amount: the one that counts until its first change of amount. */
  amount: number | null;
  /** When the entry counts, and its later amounts. Left out for none. */
  dates?: BudgetDatesValues;
  frequency: Frequency;
  category: string;
  isEssential: boolean;
}

/** A form that passed its checks: a name and an amount. */
export type ValidEntryValues = EntryValues & { amount: number; dates: BudgetDatesValues };

export interface BudgetEntryFormProps {
  mode: "add" | "edit";
  initial: EntryValues;
  /** This month: the amount shown and typed is the one in force in it. */
  month: BudgetMonth;
  /** Whether new dates can be set; saved ones show, and can be removed, either way. */
  canSetDates?: boolean;
  /** The existing categories an entry may sit in, in the editor's order. */
  categories: ReadonlyArray<string>;
  /** A save or delete is running: the buttons say so and ignore presses. */
  saving?: boolean;
  /** What went wrong with the last save or delete, in web's words. */
  error?: string | null;
  /**
   * The connection dropped while the form was open (E12 S7 follow-up): what was typed stays and can
   * still be changed, Save and Delete are off, and one line says saving needs a connection.
   */
  offline?: boolean;
  /**
   * Offline, but this change is kept on the phone and sent on reconnect (11 December 2026): Save
   * works, and one line says so. Delete stays off unless the screen passes one that works offline.
   */
  savesLater?: boolean;
  onSave: (values: ValidEntryValues) => void;
  /** Every press of Save, before the checks: the screen clears the last save's error. */
  onTry?: () => void;
  /**
   * What is wrong with a typed amount, in words, or null: the account forms' one check (a minus,
   * text it cannot read, over the contract's limit), given by the screen. A blank amount is this
   * form's own "Enter an amount". Without it only a blank or unreadable amount is refused.
   */
  checkAmount?: (value: number | null, text: string) => string | null;
  /** A Save refused for a field: the screen brings the top of the form, with its alert, into view. */
  onInvalid?: () => void;
  /** The dates took the form's place, or gave it back: the screen brings the top into view. */
  onStep?: () => void;
  onCancel: () => void;
  /** Edit only: asks to delete the entry (the screen confirms first). */
  onDelete?: () => void;
  /** Defaults to "budget-entry-form". */
  testID?: string;
}

/** The amount that counts in a month, or null while none has been typed. */
function amountInForce(
  own: number | null,
  dates: BudgetDatesValues,
  month: BudgetMonth,
): number | null {
  const started = dates.amountChanges.some((change) => change.month <= month);
  return own === null && !started
    ? null
    : budgetAmountInMonth({ amount: own ?? 0, amountChanges: dates.amountChanges }, month);
}

/** The income category: always counted, so it has no Essential switch (web's editor). */
const INCOME = "income";

/**
 * Add or edit one of the person's own budget entries, with web's labels (`BudgetEntryDialog`):
 * name, amount, how often, the category it sits in and, for spending, "Essential spending". A
 * missing name or amount says what is needed (copy guide 5.6) and sends nothing. It saves nothing
 * itself: the screen sends the change and passes back what went wrong.
 */
export function BudgetEntryForm({
  mode,
  initial,
  month,
  canSetDates = false,
  categories,
  saving = false,
  error = null,
  offline = false,
  savesLater = false,
  onSave,
  onTry,
  checkAmount,
  onInvalid,
  onStep,
  onCancel,
  onDelete,
  testID = "budget-entry-form",
}: BudgetEntryFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const initialDates = initial.dates ?? NO_BUDGET_DATES;
  // `values.amount` is the amount in force this month, as typed; `own` is the entry's own.
  const [own, setOwn] = useState(initial.amount);
  const [dates, setDates] = useState(initialDates);
  const [settingDates, setSettingDates] = useState(false);
  const [values, setValues] = useState(() => ({
    ...initial,
    amount: amountInForce(initial.amount, initialDates, month),
  }));
  const [tried, setTried] = useState(false);
  const [amountText, setAmountText] = useState(() =>
    values.amount === null ? "" : String(values.amount),
  );
  /** The entry's own amount and its dates with what is typed in the amount box put in. */
  const withTyped = (typed: number) => {
    const update = budgetAmountUpdate(dates, month, typed);
    return "amount" in update
      ? { amount: update.amount, dates }
      : { amount: own ?? typed, dates: { ...dates, ...update } };
  };
  const openDates = () => {
    if (values.amount !== null) {
      const typed = withTyped(values.amount);
      setOwn(typed.amount);
      setDates(typed.dates);
    }
    setSettingDates(true);
    onStep?.();
  };
  const applyDates = (next: BudgetDatesValues) => {
    const amount = amountInForce(own, next, month);
    setDates(next);
    setValues((v) => ({ ...v, amount }));
    setAmountText(amount === null ? "" : String(amount));
  };
  const set = <K extends keyof EntryValues>(key: K, value: EntryValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  const nameError = tried && values.name.trim() === "" ? EDITOR.nameMissing : null;
  const amountProblem =
    values.amount === null && amountText.trim() === ""
      ? EDITOR.amountMissing
      : checkAmount
        ? checkAmount(values.amount, amountText)
        : values.amount === null
          ? EDITOR.amountMissing
          : null;
  const amountOk = values.amount !== null && amountProblem === null;
  const amountError = tried ? amountProblem : null;
  const invalid = tried && (nameError !== null || amountError !== null);
  const options = categories.map((c) => ({ value: c, label: categoryLabel(c) }));

  const submit = () => {
    if (offline) {
      return;
    }
    onTry?.();
    setTried(true);
    const name = values.name.trim();
    if (name === "" || values.amount === null || !amountOk) {
      onInvalid?.();
      return;
    }
    onSave({ ...values, name, ...withTyped(values.amount) });
  };

  if (settingDates) {
    const close = () => {
      setSettingDates(false);
      onStep?.();
    };
    return (
      <BudgetDatesForm
        entryName={values.name.trim()}
        initial={dates}
        today={month}
        checkAmount={checkAmount}
        onUse={(next) => {
          applyDates(next);
          close();
        }}
        onCancel={close}
        onInvalid={onInvalid}
        testID={`${testID}-dates-form`}
      />
    );
  }
  const datesText = budgetDatesText({ ...dates, frequency: values.frequency }, month);

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {mode === "add" ? addToLabel(initial.category) : EDITOR.editTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {invalid ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      {/* While it saves the fields are locked: the save sends what was there when Save was pressed
          and the sheet then closes, so a change made after that was lost (10 Dec 2026). */}
      <FormField label={EDITOR.name} error={nameError}>
        <TextField
          editable={!saving}
          value={values.name}
          onChangeText={(name) => set("name", name)}
          accessibilityLabel={EDITOR.name}
          testID={`${testID}-name`}
        />
      </FormField>
      <FormField label={EDITOR.amount} error={amountError}>
        <CurrencyInput
          editable={!saving}
          value={values.amount}
          onValueChange={(amount, text) => {
            set("amount", amount);
            setAmountText(text);
          }}
          accessibilityLabel={EDITOR.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <OptionList
        label={EDITOR.frequency}
        disabled={saving}
        options={FREQUENCY_OPTIONS}
        value={values.frequency}
        onChange={(frequency) => set("frequency", frequency)}
        testID={`${testID}-frequency`}
      />
      <OptionList
        label={EDITOR.category}
        disabled={saving}
        options={options}
        value={values.category}
        onChange={(category) => set("category", category)}
        testID={`${testID}-category`}
      />
      {values.category === INCOME ? null : (
        <Switch
          label={EDITOR.essential}
          disabled={saving}
          hint={EDITOR.essentialHint}
          value={values.isEssential}
          onValueChange={(isEssential) => set("isEssential", isEssential)}
          testID={`${testID}-essential`}
        />
      )}
      {canSetDates || datesText ? (
        <View style={styles.dates} testID={`${testID}-dates`}>
          <Text textStyle="label.md">{DATES.heading}</Text>
          {datesText ? <Text color="secondary">{datesText}</Text> : null}
          <Button
            label={canSetDates ? (datesText ? DATES.change : DATES.add) : DATES.remove}
            variant="outline"
            size="sm"
            disabled={saving}
            style={styles.start}
            testID={`${testID}-dates-button`}
            onPress={canSetDates ? openDates : () => applyDates(NO_BUDGET_DATES)}
          />
        </View>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={EDITOR.save}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={submit}
        />
        <Button
          label={EDITOR.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
        {mode === "edit" && onDelete ? (
          <Button
            label={EDITOR.deleteEntry}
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
