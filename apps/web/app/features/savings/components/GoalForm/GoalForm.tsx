import { GOAL_FORM } from "@flump/copy/savingsGoals";
import {
  Button,
  CurrencyInput,
  controlProps,
  FormField,
  InlineAlert,
  Select,
  TextInput,
} from "@repo/ui";
import { useId, useState } from "react";
import type { FC, FormEvent } from "react";
import { goalActions, goalFields, goalForm } from "./GoalForm.styles";

/** A problem with one field, shown under it. */
interface FieldError {
  field: "label" | "amount" | "account";
  message: string;
}

/** What a saved goal holds, as the form sends it. */
export interface GoalFormValues {
  accountId: string;
  label: string | null;
  targetAmount: number | null;
  targetDate: string | null;
}

export interface GoalFormProps {
  /** The goal being changed, or the account a new goal goes on. */
  initial: GoalFormValues;
  /**
   * The accounts a new goal can go on. With two or more, the form asks which one; leave it out
   * when the account is already known (the account page, or a change).
   */
  accounts?: ReadonlyArray<{ id: string; name: string }>;
  /** Names the save button: "Save goal" for a new one, "Save changes" for a change. */
  mode: "create" | "change";
  pending: boolean;
  error?: string | null;
  onSave: (values: GoalFormValues) => void;
  onCancel: () => void;
}

/**
 * The goal form, shared by the Savings page and the account page: what it is for, the amount and
 * an optional month. It never suggests an amount or a date (E35 R2, R4) and takes any size
 * without comment (N4).
 */
export const GoalForm: FC<GoalFormProps> = ({
  initial,
  accounts,
  mode,
  pending,
  error,
  onSave,
  onCancel,
}) => {
  const [accountId, setAccountId] = useState(initial.accountId);
  const [label, setLabel] = useState(initial.label ?? "");
  const [targetAmount, setTargetAmount] = useState<number | null>(initial.targetAmount);
  const [targetDate, setTargetDate] = useState(initial.targetDate ?? "");
  const [fieldError, setFieldError] = useState<FieldError | null>(null);
  const base = useId().replaceAll(":", "");
  const ids = { label: `${base}-label`, amount: `${base}-amount`, account: `${base}-account` };

  const askAccount = mode === "create" && accounts !== undefined && accounts.length > 1;

  /** Shows the message on its field and moves focus there, so the reader lands on the fix. */
  const fail = (field: FieldError["field"], message: string) => {
    setFieldError({ field, message });
    document.getElementById(ids[field])?.focus();
  };

  const handleSubmit = (event: FormEvent) => {
    event.preventDefault();
    const trimmedLabel = label.trim();
    if (trimmedLabel === "" && targetAmount === null) {
      fail("label", GOAL_FORM.needLabelOrAmount);
      return;
    }
    if (targetAmount !== null && targetAmount < 0) {
      fail("amount", GOAL_FORM.amountNegative);
      return;
    }
    if (askAccount && accountId === "") {
      fail("account", GOAL_FORM.needAccount);
      return;
    }
    setFieldError(null);
    onSave({
      accountId,
      label: trimmedLabel === "" ? null : trimmedLabel,
      targetAmount,
      targetDate: targetDate.trim() === "" ? null : targetDate.trim(),
    });
  };

  const clearError = () => setFieldError(null);

  return (
    <form className={goalForm()} noValidate onSubmit={handleSubmit}>
      <div className={goalFields()}>
        <FormField
          error={fieldError?.field === "label" ? fieldError.message : undefined}
          id={ids.label}
          label={GOAL_FORM.label}
        >
          {(fp) => (
            <TextInput
              {...controlProps(fp)}
              maxLength={120}
              onChange={(e) => {
                setLabel(e.target.value);
                clearError();
              }}
              value={label}
            />
          )}
        </FormField>
        <FormField
          error={fieldError?.field === "amount" ? fieldError.message : undefined}
          id={ids.amount}
          label={GOAL_FORM.amount}
        >
          {(fp) => (
            <CurrencyInput
              {...controlProps(fp)}
              onValueChange={(next) => {
                setTargetAmount(next);
                clearError();
              }}
              value={targetAmount}
            />
          )}
        </FormField>
        <FormField label={GOAL_FORM.date}>
          {(fp) => (
            <TextInput
              {...controlProps(fp)}
              onChange={(e) => {
                setTargetDate(e.target.value);
                clearError();
              }}
              type="date"
              value={targetDate}
            />
          )}
        </FormField>
        {askAccount ? (
          <FormField
            error={fieldError?.field === "account" ? fieldError.message : undefined}
            id={ids.account}
            label={GOAL_FORM.account}
          >
            {(fp) => (
              <Select
                {...controlProps(fp)}
                onChange={(e) => {
                  setAccountId(e.target.value);
                  clearError();
                }}
                options={accounts.map((a) => ({ value: a.id, label: a.name }))}
                placeholder={GOAL_FORM.chooseAccount}
                value={accountId}
              />
            )}
          </FormField>
        ) : null}
      </div>

      {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}

      <div className={goalActions()}>
        <Button disabled={pending} size="sm" type="submit">
          {pending ? "Saving…" : mode === "create" ? GOAL_FORM.save : GOAL_FORM.saveChanges}
        </Button>
        <Button disabled={pending} onClick={onCancel} size="sm" type="button" variant="ghost">
          {GOAL_FORM.cancel}
        </Button>
      </div>
    </form>
  );
};
