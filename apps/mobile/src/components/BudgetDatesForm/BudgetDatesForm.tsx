import { FIX_FIELDS } from "@flump/copy/accountForms";
import { DATES, DATES_PROBLEM, EDITOR } from "@flump/copy/budget";
import {
  budgetDatesDraftProblems,
  firstBudgetDatesProblem,
  MAX_BUDGET_AMOUNT_CHANGES,
  sortedAmountChanges,
} from "@flump/finance-engine/budget";
import type {
  BudgetChangeDraft,
  BudgetDatesValues,
  BudgetMonth,
} from "@flump/finance-engine/budget";
import { useEffect, useMemo, useRef, useState } from "react";
import { AccessibilityInfo, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { Button } from "../Button/Button";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { useMarkSheetEdited } from "../SheetModal/sheetEdit";
import { Text } from "../Text/Text";
import { createStyles } from "./BudgetDatesForm.styles";

export interface BudgetDatesFormProps {
  /** The entry's name, empty while a new entry has none. */
  entryName: string;
  initial: BudgetDatesValues;
  /** This month. */
  today: BudgetMonth;
  /** The dates to save with the entry, checked and with the changes in month order. */
  onUse: (dates: BudgetDatesValues) => void;
  onCancel: () => void;
  /** What is wrong with a typed amount, in words, or null: the entry form's own check. */
  checkAmount?: (value: number | null, text: string) => string | null;
  /** A press refused for a field: the screen brings the top of the form into view. */
  onInvalid?: () => void;
  /** False on a line linked to a saved figure: its amount changes where it is saved. */
  allowChanges?: boolean;
  /** Defaults to "budget-dates-form". */
  testID?: string;
}

interface Draft extends BudgetChangeDraft {
  /** As typed, so an amount it cannot read is not taken for a blank one. */
  text: string;
}

/**
 * When a budget entry counts (budget lines with dates, 22 Dec 2026), web's `BudgetDatesDialog` in
 * the entry's own sheet: the first and last month, and new amounts from later months. Every part
 * can be left empty. It saves nothing: the entry form takes the dates and saves them with the rest.
 */
export function BudgetDatesForm({
  entryName,
  initial,
  today,
  onUse,
  onCancel,
  checkAmount,
  onInvalid,
  allowChanges = true,
  testID = "budget-dates-form",
}: BudgetDatesFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const markEdited = useMarkSheetEdited();
  const [startMonth, setStartMonth] = useState(initial.startMonth);
  const [endMonth, setEndMonth] = useState(initial.endMonth);
  const [drafts, setDrafts] = useState<ReadonlyArray<Draft>>(() =>
    initial.amountChanges.map(({ month, amount }, key) => ({
      key,
      month,
      amount,
      text: String(amount),
    })),
  );
  const nextKey = useRef(initial.amountChanges.length);
  // The changes there at the last press: one added since is not told off before it is filled in.
  const [checked, setChecked] = useState<ReadonlySet<number> | null>(null);
  const title = DATES.title(entryName);
  // The form takes the entry's place in the sheet, so its name is said without moving focus.
  useEffect(() => {
    AccessibilityInfo.announceForAccessibility(title);
  }, [title]);

  const problems = budgetDatesDraftProblems(startMonth, endMonth, drafts);
  const amountError = ({ amount, text }: Draft): string | null =>
    text.trim() === ""
      ? DATES_PROBLEM.amount
      : (checkAmount?.(amount, text) ?? (amount === null ? DATES_PROBLEM.amount : null));
  const shown = (key: number) => checked?.has(key) === true;
  const monthError = (key: number) => {
    const problem = problems.months.get(key);
    return problem ? DATES_PROBLEM[problem] : null;
  };
  const wrong = (draft: Draft) => monthError(draft.key) !== null || amountError(draft) !== null;
  const endError = checked && problems.end ? DATES_PROBLEM[problems.end] : null;
  const invalid = endError !== null || drafts.some((draft) => shown(draft.key) && wrong(draft));

  const edit = (key: number, update: Partial<Draft>) =>
    setDrafts((was) => was.map((draft) => (draft.key === key ? { ...draft, ...update } : draft)));

  const submit = () => {
    setChecked(new Set(drafts.map(({ key }) => key)));
    if (firstBudgetDatesProblem(problems, drafts) || drafts.some(wrong)) {
      onInvalid?.();
      return;
    }
    onUse({
      startMonth,
      endMonth,
      amountChanges: sortedAmountChanges(
        drafts.flatMap(({ month, amount }) =>
          month !== null && amount !== null ? [{ month, amount }] : [],
        ),
      ),
    });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {title}
      </Text>
      <Text color="secondary">{DATES.description}</Text>
      {invalid ? <InlineAlert message={FIX_FIELDS} testID={`${testID}-fix`} /> : null}
      <BudgetMonthField
        label={DATES.starts}
        hint={DATES.startsInfo}
        emptyLabel={DATES.noMonth}
        today={today}
        value={startMonth}
        onChange={setStartMonth}
        testID={`${testID}-start`}
      />
      <BudgetMonthField
        label={DATES.ends}
        hint={DATES.endsInfo}
        error={endError}
        emptyLabel={DATES.noMonth}
        today={today}
        value={endMonth}
        onChange={setEndMonth}
        testID={`${testID}-end`}
      />
      {allowChanges ? (
        <>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {DATES.changes}
          </Text>
          {drafts.map((draft, index) => {
            const { key, month, amount } = draft;
            const id = `${testID}-change-${key}`;
            return (
              <View key={key} style={styles.change} testID={id}>
                <Text textStyle="label.md">{DATES.changeNumber(index + 1)}</Text>
                <BudgetMonthField
                  label={DATES.from}
                  name={DATES.inChange(index + 1, DATES.from)}
                  error={shown(key) ? monthError(key) : null}
                  emptyLabel={DATES.chooseMonth}
                  today={today}
                  value={month}
                  onChange={(next) => edit(key, { month: next })}
                  testID={`${id}-from`}
                />
                <FormField label={DATES.newAmount} error={shown(key) ? amountError(draft) : null}>
                  <CurrencyInput
                    value={amount}
                    onValueChange={(next, text) => edit(key, { amount: next, text })}
                    accessibilityLabel={DATES.inChange(index + 1, DATES.newAmount)}
                    testID={`${id}-amount`}
                  />
                </FormField>
                <Button
                  label={DATES.removeChange}
                  accessibilityLabel={DATES.inChange(index + 1, DATES.removeChange)}
                  variant="ghost"
                  size="sm"
                  style={styles.start}
                  testID={`${id}-remove`}
                  onPress={() => {
                    markEdited();
                    setDrafts((was) => was.filter((other) => other.key !== key));
                    AccessibilityInfo.announceForAccessibility(DATES.changeRemoved(index + 1));
                  }}
                />
              </View>
            );
          })}
          <Button
            label={DATES.addChange}
            icon="plus"
            variant="outline"
            size="sm"
            style={styles.start}
            disabled={drafts.length >= MAX_BUDGET_AMOUNT_CHANGES}
            testID={`${testID}-add-change`}
            onPress={() => {
              markEdited();
              const key = nextKey.current++;
              setDrafts((was) => [...was, { key, month: null, amount: null, text: "" }]);
              AccessibilityInfo.announceForAccessibility(DATES.changeAdded(drafts.length + 1));
            }}
          />
        </>
      ) : (
        <Text textStyle="body.sm" color="secondary">
          {DATES.linkedAmount}
        </Text>
      )}
      <View style={styles.actions}>
        <Button label={DATES.use} testID={`${testID}-use`} onPress={submit} />
        <Button
          label={EDITOR.cancel}
          variant="ghost"
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
      </View>
    </View>
  );
}
