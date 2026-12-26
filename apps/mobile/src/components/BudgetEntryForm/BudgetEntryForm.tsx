import { FIX_FIELDS } from "@flump/copy/accountForms";
import {
  addToLabel,
  budgetDatesText,
  categoryLabel,
  DATES,
  EDITOR,
  FREQUENCY_OPTIONS,
  paidInText,
} from "@flump/copy/budget";
import {
  DUE_MONTHS,
  ONCE_OPTION,
  ONE_OFF,
  oneOffPreview,
  oneOffProblemText,
} from "@flump/copy/budgetBills";
import {
  budgetAmountInMonth,
  budgetAmountUpdate,
  budgetFrequencyChoice,
  budgetRowMonthly,
  NO_BUDGET_DATES,
  oneOffDraftFor,
  oneOffDraftProblems,
  oneOffFromDraft,
  takesBudgetPaymentDay,
} from "@flump/finance-engine/budget";
import type {
  BudgetDatesValues,
  BudgetMonth,
  OneOffDraftProblem,
} from "@flump/finance-engine/budget";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import { useMemo, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetDatesForm } from "../BudgetDatesForm/BudgetDatesForm";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DueMonthsField } from "../DueMonthsField/DueMonthsField";
import { EntryOwnershipField, isShareValid } from "../EntryOwnershipField/EntryOwnershipField";
import type { EntryOwnership } from "../EntryOwnershipField/EntryOwnershipField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { OptionList } from "../OptionList/OptionList";
import { PaymentDayField } from "../PaymentDayField/PaymentDayField";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { TextField } from "../TextField/TextField";
import { createStyles } from "./BudgetEntryForm.styles";

type Frequency = (typeof FREQUENCY_OPTIONS)[number]["value"];

const FREQUENCY_AND_ONCE_OPTIONS = [...FREQUENCY_OPTIONS, ONCE_OPTION] as const;

/** What the form edits, as saved. `amount` is null until one is typed: blank is never £0. */
export interface EntryValues {
  name: string;
  /** The entry's own amount: the one that counts until its first change of amount. */
  amount: number | null;
  /** When the entry counts, and its later amounts. Left out for none. */
  dates?: BudgetDatesValues;
  frequency: Frequency;
  dueMonths?: ReadonlyArray<number>;
  oneOff?: boolean;
  paymentDay?: number | null;
  isIncome?: boolean;
  category: string;
  isEssential: boolean;
  /** Whose it is, and the share a joint entry counts at. Left out where the form does not ask. */
  ownership?: EntryOwnership;
}

/** A form that passed its checks: a name and an amount. */
export type ValidEntryValues = Omit<EntryValues, "dueMonths" | "isIncome"> & {
  amount: number;
  dates: BudgetDatesValues;
  dueMonths?: Array<number>;
};

export interface BudgetEntryFormProps {
  mode: "add" | "edit";
  initial: EntryValues;
  /** This month: the amount shown and typed is the one in force in it. */
  month: BudgetMonth;
  /** Whether new dates can be set; saved ones show, and can be removed, either way. */
  canSetDates?: boolean;
  canSetBills?: boolean;
  /** The existing categories an entry may sit in, in the editor's order. */
  categories: ReadonlyArray<string>;
  /** A save or delete is running: the buttons say so and ignore presses. */
  saving?: boolean;
  /** One line under the title, such as where a filled-in amount comes from. */
  note?: string;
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
  /**
   * The dates took the form's place, or gave it back: the screen brings the top into view. `back`
   * returns to the entry while the dates are open, for the phone's own Back, and is null after.
   */
  onStep?: (back: (() => void) | null) => void;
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
  month: thisMonth,
  canSetDates = false,
  canSetBills = false,
  categories,
  saving = false,
  note,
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
  const markEdited = useMarkSheetEdited();
  // The month the form opened in: the amount shown is the one in force then, so a form left open
  // past midnight never saves it as the next month's.
  const [month] = useState(thisMonth);
  const initialDates = initial.oneOff ? NO_BUDGET_DATES : (initial.dates ?? NO_BUDGET_DATES);
  const [once, setOnce] = useState(() => {
    const { dueMonth, fromMonth } = oneOffDraftFor(
      { ...initial.dates, oneOff: initial.oneOff },
      null,
      month,
    );
    return { dueMonth, fromMonth };
  });
  // `values.amount` is the amount in force this month, as typed; `own` is the entry's own.
  const [own, setOwn] = useState(initial.amount);
  const [dates, setDates] = useState(initialDates);
  const [settingDates, setSettingDates] = useState(false);
  const [values, setValues] = useState(() => ({
    ...initial,
    amount: amountInForce(initial.amount, initialDates, month),
  }));
  const [initialName] = useState(initial.name);
  const [tried, setTried] = useState(false);
  // A press of the dates button with an amount it cannot read: only the amount is told off.
  const [amountTried, setAmountTried] = useState(false);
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
  const applyDates = (next: BudgetDatesValues) => {
    const amount = amountInForce(own, next, month);
    setDates(next);
    setValues((v) => ({ ...v, amount }));
    setAmountText(amount === null ? "" : String(amount));
  };
  const set = <K extends keyof EntryValues>(key: K, value: EntryValues[K]) =>
    setValues((v) => ({ ...v, [key]: value }));
  // A name saved before the limit may stay as it is; a changed one must fit.
  const nameTooLong =
    values.name.trim().length > MAX_BUDGET_NAME_LENGTH && values.name.trim() !== initialName;
  const nameProblem =
    values.name.trim() === "" ? EDITOR.nameMissing : nameTooLong ? EDITOR.nameTooLong : null;
  const nameError = tried ? nameProblem : null;
  const typedProblem =
    values.amount === null && amountText.trim() === ""
      ? EDITOR.amountMissing
      : checkAmount
        ? checkAmount(values.amount, amountText)
        : values.amount === null
          ? EDITOR.amountMissing
          : null;
  const amountProblem =
    typedProblem ??
    (values.oneOff && !(values.amount !== null && values.amount > 0)
      ? oneOffProblemText("amount")
      : null);
  const isIncome =
    values.category === INCOME || (initial.isIncome === true && initial.category !== INCOME);
  const takesDay = takesBudgetPaymentDay({ ...values, isIncome });
  const oneOffDraft = { amount: values.amount, ...once };
  const oneOffProblems = values.oneOff ? oneOffDraftProblems(oneOffDraft, isIncome) : [];
  const oneOff = values.oneOff ? oneOffFromDraft(oneOffDraft, isIncome) : null;
  const monthProblem = (...kinds: Array<OneOffDraftProblem>) => {
    const problem = tried ? kinds.find((kind) => oneOffProblems.includes(kind)) : undefined;
    return problem ? oneOffProblemText(problem) : null;
  };
  const amountOk = values.amount !== null && amountProblem === null;
  const amountError = tried || amountTried ? amountProblem : null;
  const shareOk = values.ownership === undefined || isShareValid(values.ownership);
  const invalid =
    nameError !== null ||
    amountError !== null ||
    (tried && (!shareOk || oneOffProblems.length > 0));
  const options = categories.map((c) => ({ value: c, label: categoryLabel(c) }));

  const title = mode === "add" ? addToLabel(initial.category) : EDITOR.editTitle;
  const closeDates = () => {
    setSettingDates(false);
    onStep?.(null);
    // The entry takes the dates' place back, so its name is said without moving focus.
    AccessibilityInfo.announceForAccessibility(title);
  };
  const openDates = () => {
    // The dates take the box's place, so text it cannot read would be lost: say so first.
    if (amountText.trim() !== "" && !amountOk) {
      setAmountTried(true);
      onInvalid?.();
      return;
    }
    if (values.amount !== null) {
      const typed = withTyped(values.amount);
      setOwn(typed.amount);
      setDates(typed.dates);
    }
    setSettingDates(true);
    onStep?.(closeDates);
  };
  /** The amount in the box stays, as the entry's own: only when it counts goes. */
  const removeDates = () => {
    markEdited();
    setOwn(values.amount ?? own);
    setDates(NO_BUDGET_DATES);
    AccessibilityInfo.announceForAccessibility(DATES.removed);
  };

  const submit = () => {
    if (offline) {
      return;
    }
    onTry?.();
    setTried(true);
    const name = values.name.trim();
    if (nameProblem !== null || values.amount === null || !amountOk || !shareOk) {
      onInvalid?.();
      return;
    }
    const { dueMonths = [], isIncome: _isIncome, ...rest } = values;
    const entry = { ...rest, paymentDay: takesDay ? (values.paymentDay ?? null) : null };
    if (values.oneOff) {
      if (!oneOff) {
        onInvalid?.();
        return;
      }
      const { startMonth, endMonth, amountChanges } = oneOff;
      onSave({
        ...entry,
        name,
        amount: oneOff.amount,
        frequency: oneOff.frequency,
        dates: { startMonth, endMonth, amountChanges },
      });
      return;
    }
    onSave({
      ...entry,
      name,
      dueMonths: values.frequency === "annual" && dueMonths.length > 0 ? [...dueMonths] : undefined,
      ...withTyped(values.amount),
    });
  };

  const chooseFrequency = (choice: (typeof FREQUENCY_AND_ONCE_OPTIONS)[number]["value"]) => {
    if (choice === "once") {
      setValues((v) => ({
        ...v,
        frequency: "annual",
        oneOff: true,
        isEssential: mode === "add" ? false : v.isEssential,
      }));
      return;
    }
    setValues((v) => ({
      ...v,
      frequency: choice,
      oneOff: undefined,
      isEssential: mode === "add" && v.oneOff ? initial.isEssential : v.isEssential,
    }));
  };
  const removeDueMonths = () => {
    markEdited();
    set("dueMonths", []);
    AccessibilityInfo.announceForAccessibility(DUE_MONTHS.removed);
  };

  if (settingDates) {
    return (
      <BudgetDatesForm
        entryName={values.name.trim()}
        initial={dates}
        today={month}
        checkAmount={checkAmount}
        onUse={(next) => {
          markEdited({ stepKept: true });
          applyDates(next);
          closeDates();
        }}
        onCancel={closeDates}
        onInvalid={onInvalid}
        testID={`${testID}-dates-form`}
      />
    );
  }
  // Said from what is in the amount box, as it would be saved.
  const shownDates = values.amount === null ? dates : withTyped(values.amount).dates;
  const savedMonthsText = paidInText(values.dueMonths);
  const datesText = budgetDatesText({ ...shownDates, frequency: values.frequency }, month);

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {title}
      </Text>
      {note ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-note`}>
          {note}
        </Text>
      ) : null}
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : savesLater ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {invalid ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}
      {/* While it saves the fields are locked: the save sends what was there when Save was pressed
          and the sheet then closes, so a change made after that was lost (10 Dec 2026). */}
      <FormField label={EDITOR.name} error={nameError}>
        <TextField
          editable={!saving}
          value={values.name}
          onChangeText={(name) => set("name", name)}
          // Room for a longer name saved before the limit: a smaller number would lock it on iOS and
          // cut it on Android.
          maxLength={Math.max(MAX_BUDGET_NAME_LENGTH, initialName.length)}
          accessibilityLabel={EDITOR.name}
          testID={`${testID}-name`}
        />
      </FormField>
      <FormField
        label={values.oneOff ? ONE_OFF.total : EDITOR.amount}
        hint={values.oneOff && isIncome ? ONE_OFF.incomeHint : undefined}
        error={amountError}
      >
        <CurrencyInput
          editable={!saving}
          value={values.amount}
          onValueChange={(amount, text) => {
            set("amount", amount);
            setAmountText(text);
            setAmountTried(false);
          }}
          accessibilityLabel={values.oneOff ? ONE_OFF.total : EDITOR.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <OptionList
        label={EDITOR.frequency}
        disabled={saving}
        options={canSetBills || initial.oneOff ? FREQUENCY_AND_ONCE_OPTIONS : FREQUENCY_OPTIONS}
        value={budgetFrequencyChoice({ frequency: values.frequency, oneOff: values.oneOff })}
        onChange={chooseFrequency}
        testID={`${testID}-frequency`}
      />
      {values.oneOff && !canSetBills ? (
        <Text color="secondary" tabular testID={`${testID}-once-text`}>
          {oneOff && budgetDatesText(oneOff, month)}
        </Text>
      ) : values.oneOff ? (
        <View style={styles.once} testID={`${testID}-once`}>
          <BudgetMonthField
            ahead
            label={isIncome ? ONE_OFF.arrives : ONE_OFF.due}
            emptyLabel={DATES.chooseMonth}
            error={monthProblem("dueMonth")}
            today={month}
            value={once.dueMonth}
            onChange={(dueMonth) => setOnce((was) => ({ ...was, dueMonth }))}
            testID={`${testID}-due`}
          />
          {isIncome ? null : (
            <BudgetMonthField
              ahead
              label={ONE_OFF.from}
              hint={ONE_OFF.fromInfo}
              emptyLabel={DATES.chooseMonth}
              error={monthProblem("fromMonth", "fromAfterDue")}
              today={month}
              value={once.fromMonth}
              onChange={(fromMonth) => setOnce((was) => ({ ...was, fromMonth }))}
              testID={`${testID}-from`}
            />
          )}
          {oneOff?.startMonth && oneOff.endMonth ? (
            <Text
              accessibilityLiveRegion="polite"
              textStyle="body.sm"
              color="secondary"
              tabular
              testID={`${testID}-once-preview`}
            >
              {oneOffPreview(
                budgetRowMonthly({ ...values.ownership, ...oneOff }),
                oneOff.startMonth,
                oneOff.endMonth,
              )}
            </Text>
          ) : null}
        </View>
      ) : values.frequency !== "annual" ? null : canSetBills ? (
        <DueMonthsField
          value={values.dueMonths ?? []}
          disabled={saving}
          onChange={(dueMonths) => set("dueMonths", dueMonths)}
          testID={`${testID}-due-months`}
        />
      ) : savedMonthsText ? (
        <View style={styles.dates} testID={`${testID}-saved-months`}>
          <Text color="secondary">{`${savedMonthsText}.`}</Text>
          <Button
            label={DUE_MONTHS.remove}
            variant="outline"
            size="sm"
            disabled={saving}
            style={styles.start}
            testID={`${testID}-remove-months`}
            onPress={removeDueMonths}
          />
        </View>
      ) : null}
      {takesDay ? (
        <PaymentDayField
          value={values.paymentDay ?? null}
          disabled={saving}
          onChange={(paymentDay) => set("paymentDay", paymentDay)}
          testID={`${testID}-payment-day`}
        />
      ) : null}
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
      {values.ownership ? (
        <EntryOwnershipField
          value={values.ownership}
          onChange={(ownership) => set("ownership", ownership)}
          tried={tried}
          disabled={saving}
          testID={`${testID}-ownership`}
        />
      ) : null}
      {!values.oneOff && (canSetDates || datesText) ? (
        <View style={styles.dates} testID={`${testID}-dates`}>
          <Text textStyle="label.md">{DATES.heading}</Text>
          {datesText ? (
            <Text color="secondary" tabular>
              {datesText}
            </Text>
          ) : null}
          <Button
            label={canSetDates ? (datesText ? DATES.change : DATES.add) : DATES.remove}
            variant="outline"
            size="sm"
            disabled={saving}
            style={styles.start}
            testID={`${testID}-dates-button`}
            onPress={canSetDates ? openDates : removeDates}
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
