import { FIX_FIELDS } from "@flump/copy/accountForms";
import { BREATHING_ROOM_CHOICES, budgetDatesText, DATES, EDITOR } from "@flump/copy/budget";
import { AMOUNT_A_MONTH, TYPE_OWN_FIGURE } from "@flump/copy/budgetEdit";
import { NO_BUDGET_DATES } from "@flump/finance-engine/budget";
import type { BudgetDatesValues, BudgetMonth } from "@flump/finance-engine/budget";
import { useMemo, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { OFFLINE_EDITS, SAVE_NEEDS_CONNECTION } from "../../copy/offline";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetDatesForm } from "../BudgetDatesForm/BudgetDatesForm";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { EntryOwnershipField, isShareValid } from "../EntryOwnershipField/EntryOwnershipField";
import type { EntryOwnership } from "../EntryOwnershipField/EntryOwnershipField";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { formatWholePounds, Money } from "../Money/Money";
import { PaymentDayField } from "../PaymentDayField/PaymentDayField";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { createStyles } from "./LinkedEntryForm.styles";

/** What a linked line's sheet shows and what of it can change here. */
export interface LinkedEntryView {
  title: string;
  /** Where the figure comes from, or what Save stores, in a sentence. */
  source: string;
  /** The amount, where it can be typed here. */
  field?: { label: string; hint?: string; initial: number | null };
  /** The figure a month, where it is changed on another page; null when it is not set. */
  figure?: number | null;
  /** The page the figure is kept on. */
  link?: { label: string; onPress: () => void };
  /** Whose a rent is, where the entry can be shared. */
  ownership?: EntryOwnership;
  /** When the line counts, where it has a saved entry to keep the dates on. */
  dates?: BudgetDatesValues;
  paymentDay?: number | null;
}

/** What Save sends: only what the sheet offered. */
export interface LinkedEntryValues {
  amount?: number;
  ownership?: EntryOwnership;
  dates?: BudgetDatesValues;
  paymentDay?: number | null;
}

export interface LinkedEntryFormProps {
  view: LinkedEntryView;
  month: BudgetMonth;
  /** Whether new dates can be set; saved ones show, and can be removed, either way. */
  canSetDates?: boolean;
  saving?: boolean;
  error?: string | null;
  offline?: boolean;
  savesLater?: boolean;
  onSave: (values: LinkedEntryValues) => void;
  /** What is wrong with the typed amount, blank included, in words, or null. */
  checkAmount: (value: number | null, text: string) => string | null;
  onInvalid?: () => void;
  /** The dates took the form's place, or gave it back (as `BudgetEntryForm`'s). */
  onStep?: (back: (() => void) | null) => void;
  onCancel: () => void;
  /** Turns the line into the person's own entry. Left out where no saved entry is behind it. */
  onTypeOwn?: () => void;
  onDelete?: () => void;
  /** Defaults to "linked-entry-form". */
  testID?: string;
}

/**
 * Web's `LinkedEntryRow` and housing details form as a sheet: a budget line whose figure is a saved
 * fact (take-home pay, the rent, a mortgage payment, an account's monthly amount). It says where the
 * figure comes from and offers only what can change here, so one value is stored once.
 */
export function LinkedEntryForm({
  view,
  month,
  canSetDates = false,
  saving = false,
  error = null,
  offline = false,
  savesLater = false,
  onSave,
  checkAmount,
  onInvalid,
  onStep,
  onCancel,
  onTypeOwn,
  onDelete,
  testID = "linked-entry-form",
}: LinkedEntryFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const markEdited = useMarkSheetEdited();
  const { field } = view;
  const [amount, setAmount] = useState(field?.initial ?? null);
  const [text, setText] = useState(() => (amount === null ? "" : String(amount)));
  const [ownership, setOwnership] = useState(view.ownership);
  const [dates, setDates] = useState(view.dates);
  const [paymentDay, setPaymentDay] = useState(view.paymentDay);
  const [settingDates, setSettingDates] = useState(false);
  const [tried, setTried] = useState(false);
  const [amountSent, setAmountSent] = useState(false);

  // A figure not set yet can stay so while the share or the dates change, or are put back after a
  // Save that failed.
  const leftUnset =
    field?.initial === null &&
    text === "" &&
    amount === null &&
    !amountSent &&
    (error !== null ||
      ownership?.ownership !== view.ownership?.ownership ||
      ownership?.sharePercent !== view.ownership?.sharePercent ||
      dates?.startMonth !== view.dates?.startMonth ||
      dates?.endMonth !== view.dates?.endMonth ||
      paymentDay !== view.paymentDay);
  const amountProblem = field && !leftUnset ? checkAmount(amount, text) : null;
  const amountError = tried ? amountProblem : null;
  const shareError = tried && ownership !== undefined && !isShareValid(ownership);
  const datesText = dates && budgetDatesText({ ...dates, frequency: "monthly" }, month);
  const offersDates = dates !== undefined && (canSetDates || Boolean(datesText));
  const savable =
    field !== undefined || ownership !== undefined || offersDates || paymentDay !== undefined;

  const submit = () => {
    if (offline || saving) {
      return;
    }
    setTried(true);
    setAmountSent((before) => before || (amount !== null && amountProblem === null));
    if (amountProblem !== null || (ownership !== undefined && !isShareValid(ownership))) {
      onInvalid?.();
      return;
    }
    onSave({
      ...(field && amount !== null && { amount }),
      ...(ownership && { ownership }),
      ...(dates && { dates }),
      ...(paymentDay !== undefined && { paymentDay }),
    });
  };
  const closeDates = () => {
    setSettingDates(false);
    onStep?.(null);
    AccessibilityInfo.announceForAccessibility(view.title);
  };

  if (settingDates && dates) {
    return (
      <BudgetDatesForm
        entryName={view.title}
        initial={dates}
        today={month}
        allowChanges={false}
        onUse={(next) => {
          markEdited({ stepKept: true });
          setDates(next);
          closeDates();
        }}
        onCancel={closeDates}
        onInvalid={onInvalid}
        testID={`${testID}-dates-form`}
      />
    );
  }

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {view.title}
      </Text>
      <Text color="secondary" testID={`${testID}-source`}>
        {view.source}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : savesLater && savable ? (
        <InlineAlert tone="info" message={OFFLINE_EDITS.formNote} testID={`${testID}-later`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {amountError !== null || shareError ? (
        <InlineAlert haptic={false} message={FIX_FIELDS} testID={`${testID}-fix`} />
      ) : null}
      {field ? (
        <FormField label={field.label} hint={field.hint} error={amountError}>
          <CurrencyInput
            editable={!saving}
            value={amount}
            onValueChange={(next, typed) => {
              setAmount(next);
              setText(typed);
            }}
            accessibilityLabel={field.label}
            testID={`${testID}-amount`}
          />
        </FormField>
      ) : view.figure === undefined ? null : (
        <View
          accessible
          accessibilityLabel={`${AMOUNT_A_MONTH}, ${formatWholePounds(view.figure)}`}
          style={styles.group}
          testID={`${testID}-figure`}
        >
          <Text textStyle="label.md">{AMOUNT_A_MONTH}</Text>
          <Money
            value={view.figure}
            size="row"
            color={view.figure === null ? "secondary" : "primary"}
          />
        </View>
      )}
      {view.link ? (
        <Button
          label={view.link.label}
          variant="link"
          size="sm"
          accessibilityRole="link"
          disabled={saving}
          style={styles.start}
          testID={`${testID}-link`}
          onPress={view.link.onPress}
        />
      ) : null}
      {ownership ? (
        <EntryOwnershipField
          value={ownership}
          onChange={setOwnership}
          tried={tried}
          disabled={saving}
          testID={`${testID}-ownership`}
        />
      ) : null}
      {paymentDay === undefined ? null : (
        <PaymentDayField
          value={paymentDay}
          disabled={saving}
          onChange={setPaymentDay}
          testID={`${testID}-payment-day`}
        />
      )}
      {offersDates ? (
        <View style={styles.group} testID={`${testID}-dates`}>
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
            onPress={() => {
              if (canSetDates) {
                setSettingDates(true);
                onStep?.(closeDates);
              } else {
                markEdited();
                setDates(NO_BUDGET_DATES);
                AccessibilityInfo.announceForAccessibility(DATES.removed);
              }
            }}
          />
        </View>
      ) : null}
      {onTypeOwn ? (
        <Button
          label={TYPE_OWN_FIGURE}
          variant="outline"
          size="sm"
          disabled={saving}
          style={styles.start}
          testID={`${testID}-type-own`}
          onPress={onTypeOwn}
        />
      ) : null}
      <View style={styles.actions}>
        {savable ? (
          <Button
            label={EDITOR.save}
            pending={saving}
            disabled={offline}
            testID={`${testID}-save`}
            onPress={submit}
          />
        ) : null}
        <Button
          label={savable ? EDITOR.cancel : BREATHING_ROOM_CHOICES.done}
          variant={savable ? "ghost" : "primary"}
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
        {onDelete ? (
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
