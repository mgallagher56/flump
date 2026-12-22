import { GOAL_FORM } from "@flump/copy/savingsGoals";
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
import { TextField } from "../TextField/TextField";
import { createStyles } from "./GoalForm.styles";

/** The contract's longest goal label (`AccountGoalRequest`). */
const MAX_LABEL = 120;

/** What a saved goal holds, as the form sends it (web's `GoalFormValues`). */
export interface GoalFormValues {
  accountId: string;
  label: string | null;
  targetAmount: number | null;
  /** "YYYY-MM-DD", or null for none. */
  targetDate: string | null;
}

export interface GoalFormProps {
  mode: "create" | "change";
  /** The goal being changed, or the account a new goal goes on ("" to ask). */
  initial: GoalFormValues;
  /**
   * The accounts a new goal can go on. With two or more the form asks which one; leave it out
   * when the account is already known (the account screen, or a change).
   */
  accounts?: ReadonlyArray<{ id: string; name: string }>;
  /** A save or remove is running: the buttons say so and ignore presses. */
  saving?: boolean;
  /** What went wrong with the last save or remove. */
  error?: string | null;
  /** The connection dropped while open: what was typed stays, Save and Remove are off. */
  offline?: boolean;
  /**
   * What is wrong with a typed amount, in words, or null: the account forms' one check, given by
   * the caller. Without it only text it cannot read is refused.
   */
  checkAmount?: (value: number | null, text: string) => string | null;
  onSave: (values: GoalFormValues) => void;
  /** Every press of Save, before the checks: the caller clears the last save's error. */
  onTry?: () => void;
  /** A Save refused for a field: the caller brings the top of the form into view. */
  onInvalid?: () => void;
  onCancel: () => void;
  /** Change only: asks to remove the goal (the caller confirms first). */
  onRemove?: () => void;
  /** Defaults to "goal-form". */
  testID?: string;
}

/**
 * The goal form, as web's `GoalForm`: what it is for, the amount, an optional date and, for a new
 * goal with more than one account, the account. It never suggests an amount or a date (E35 R2, R4)
 * and takes any size without comment (N4). It saves nothing itself.
 */
export function GoalForm({
  mode,
  initial,
  accounts,
  saving = false,
  error = null,
  offline = false,
  checkAmount,
  onSave,
  onTry,
  onInvalid,
  onCancel,
  onRemove,
  testID = "goal-form",
}: GoalFormProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [accountId, setAccountId] = useState(initial.accountId);
  const [label, setLabel] = useState(initial.label ?? "");
  const [amount, setAmount] = useState<number | null>(initial.targetAmount);
  const [amountText, setAmountText] = useState(() =>
    initial.targetAmount === null ? "" : String(initial.targetAmount),
  );
  const [date, setDate] = useState<{ iso: string | null; blank: boolean }>({
    iso: initial.targetDate,
    blank: initial.targetDate === null,
  });
  const [tried, setTried] = useState(false);

  const askAccount = mode === "create" && accounts !== undefined && accounts.length > 1;
  const trimmed = label.trim();
  const amountTyped = amountText.trim() !== "";
  const labelProblem =
    trimmed === "" && !amountTyped
      ? GOAL_FORM.needLabelOrAmount
      : trimmed.length > MAX_LABEL
        ? GOAL_FORM.labelTooLong
        : null;
  const amountProblem = !amountTyped
    ? null
    : checkAmount
      ? checkAmount(amount, amountText)
      : amount === null
        ? GOAL_FORM.amountNegative
        : null;
  const dateProblem = date.blank || date.iso !== null ? null : GOAL_FORM.dateInvalid;
  const accountProblem = askAccount && accountId === "" ? GOAL_FORM.needAccount : null;
  const problems = [labelProblem, amountProblem, dateProblem, accountProblem];
  const invalid = tried && problems.some((p) => p !== null);
  const shown = (problem: string | null) => (tried ? problem : null);

  const submit = () => {
    if (offline) {
      return;
    }
    onTry?.();
    setTried(true);
    if (problems.some((p) => p !== null)) {
      onInvalid?.();
      return;
    }
    onSave({
      accountId,
      label: trimmed === "" ? null : trimmed,
      targetAmount: amountTyped ? amount : null,
      targetDate: date.blank ? null : date.iso,
    });
  };

  return (
    <View style={styles.base} testID={testID}>
      <Text accessibilityRole="header" textStyle="heading.md">
        {mode === "create" ? GOAL_FORM.addTitle : GOAL_FORM.changeTitle}
      </Text>
      {offline ? (
        <InlineAlert tone="info" message={SAVE_NEEDS_CONNECTION} testID={`${testID}-offline`} />
      ) : null}
      {error ? <InlineAlert message={error} testID={`${testID}-error`} /> : null}
      {invalid ? (
        <InlineAlert haptic={false} message={GOAL_FORM.fixFields} testID={`${testID}-fix`} />
      ) : null}
      <FormField label={GOAL_FORM.label} error={shown(labelProblem)}>
        <TextField
          value={label}
          onChangeText={setLabel}
          accessibilityLabel={GOAL_FORM.label}
          testID={`${testID}-label`}
        />
      </FormField>
      <FormField label={GOAL_FORM.amount} error={shown(amountProblem)}>
        <CurrencyInput
          value={amount}
          onValueChange={(value, text) => {
            setAmount(value);
            setAmountText(text);
          }}
          accessibilityLabel={GOAL_FORM.amount}
          testID={`${testID}-amount`}
        />
      </FormField>
      <FormField label={GOAL_FORM.date} error={shown(dateProblem)}>
        <DateField
          label={GOAL_FORM.date}
          value={initial.targetDate ?? ""}
          clearable
          onValueChange={setDate}
          testID={`${testID}-date`}
        />
      </FormField>
      {askAccount ? (
        <FormField label={GOAL_FORM.account} error={shown(accountProblem)}>
          <SelectField
            label={GOAL_FORM.account}
            options={[
              ...(accountId === "" ? [{ value: "", label: GOAL_FORM.chooseAccount }] : []),
              ...accounts.map((a) => ({ value: a.id, label: a.name })),
            ]}
            value={accountId}
            onChange={setAccountId}
            busy={saving}
            testID={`${testID}-account`}
          />
        </FormField>
      ) : null}
      <View style={styles.actions}>
        <Button
          label={mode === "create" ? GOAL_FORM.save : GOAL_FORM.saveChanges}
          pending={saving}
          disabled={offline}
          testID={`${testID}-save`}
          onPress={submit}
        />
        <Button
          label={GOAL_FORM.cancel}
          variant="ghost"
          disabled={saving}
          testID={`${testID}-cancel`}
          onPress={onCancel}
        />
        {mode === "change" && onRemove ? (
          <Button
            label={GOAL_FORM.remove}
            variant="dangerSubtle"
            disabled={saving || offline}
            testID={`${testID}-remove`}
            onPress={onRemove}
          />
        ) : null}
      </View>
    </View>
  );
}
