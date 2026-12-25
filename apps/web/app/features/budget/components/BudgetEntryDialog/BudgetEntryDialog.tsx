import { BUDGET_FREQUENCIES } from "@flump/api-contract";
import { EDITOR } from "@flump/copy/budget";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import {
  Button,
  Checkbox,
  CurrencyInput,
  controlProps,
  DatePicker,
  Dialog,
  FormActions,
  FormField,
  formFieldRowRecipe,
  InlineAlert,
  Select,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent, ReactNode } from "react";
import type { BudgetEntry } from "~/types/budget";
import { oneOf } from "~/utils/optionValue";
import { useFormCheck } from "../../../../hooks/useFormCheck";
import { BUDGET_FREQUENCY_OPTIONS } from "../../budgetLabels";
import { entryForm, entryNote } from "./BudgetEntryDialog.styles";

export interface EntryFormValues {
  name: string;
  /** `null` until the user types an amount. */
  amount: number | null;
  frequency: BudgetEntry["frequency"];
  notes: string;
  isEssential: boolean;
  contractEndDate: string;
}

export const EMPTY_ENTRY_VALUES: EntryFormValues = {
  name: "",
  amount: null,
  frequency: "monthly",
  notes: "",
  isEssential: true,
  contractEndDate: "",
};

export interface BudgetEntryDialogProps {
  mode: "add" | "edit";
  initial: EntryFormValues;
  categoryLabel: string;
  isIncome: boolean;
  /** Bills can carry a contract end date for the renewal reminders. */
  showContractDate: boolean;
  saving: boolean;
  /** One line above the fields, such as where the filled-in amount comes from. */
  note?: string;
  asksFrequency?: boolean;
  children?: (
    values: EntryFormValues,
    edit: (update: Partial<EntryFormValues>) => void,
  ) => ReactNode;
  /** What went wrong with the last save; what was typed stays. */
  error?: string | null;
  onSave: (values: EntryFormValues) => void;
  onClose: () => void;
}

/** Add or edit one budget entry. Mount it only while open so the form restarts from `initial`. */
export const BudgetEntryDialog: FC<BudgetEntryDialogProps> = ({
  mode,
  initial,
  categoryLabel,
  isIncome,
  showContractDate,
  saving,
  note,
  asksFrequency = true,
  children,
  error = null,
  onSave,
  onClose,
}) => {
  const [values, setValues] = useState<EntryFormValues>(initial);
  const edit = (update: Partial<EntryFormValues>) => setValues((v) => ({ ...v, ...update }));
  const set = <K extends keyof EntryFormValues>(key: K, value: EntryFormValues[K]) =>
    edit({ [key]: value });

  // Save stays on, as in every pop-up (RC-12): what is missing is said on press.
  const { formRef, check, shown } = useFormCheck();
  const nameMissing = values.name.trim().length === 0;
  const amountMissing = values.amount === null;

  const submit = (event: FormEvent) => {
    event.preventDefault();
    check();
    if (!nameMissing && !amountMissing && !saving) {
      onSave(values);
    }
  };

  return (
    <Dialog
      id="budget-entry-dialog"
      open
      title={mode === "add" ? `Add to ${categoryLabel.toLowerCase()}` : EDITOR.editTitle}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <form ref={formRef} className={entryForm()} noValidate onSubmit={submit}>
        {note ? <p className={entryNote()}>{note}</p> : null}
        {error ? <InlineAlert tone="danger">{error}</InlineAlert> : null}
        <FormField
          error={shown(nameMissing ? EDITOR.nameMissing : undefined)}
          label={EDITOR.name}
          required
        >
          {(field) => (
            <TextInput
              {...controlProps(field)}
              maxLength={MAX_BUDGET_NAME_LENGTH}
              placeholder="For example, TV subscription"
              value={values.name}
              onChange={(e) => set("name", e.target.value)}
            />
          )}
        </FormField>
        <div className={formFieldRowRecipe()}>
          <FormField
            error={shown(amountMissing ? EDITOR.amountMissing : undefined)}
            label={EDITOR.amount}
            required
          >
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                value={values.amount}
                onValueChange={(amount) => set("amount", amount)}
              />
            )}
          </FormField>
          {asksFrequency ? (
            <FormField label={EDITOR.frequency}>
              {(field) => (
                <Select
                  {...controlProps(field)}
                  value={values.frequency}
                  onChange={(e) => {
                    const frequency = oneOf(BUDGET_FREQUENCIES, e.target.value);
                    if (frequency) {
                      set("frequency", frequency);
                    }
                  }}
                >
                  {BUDGET_FREQUENCY_OPTIONS.map((option) => (
                    <option key={option.value} value={option.value}>
                      {option.label}
                    </option>
                  ))}
                </Select>
              )}
            </FormField>
          ) : null}
        </div>
        <FormField label="Notes (optional)">
          {(field) => (
            <TextInput
              {...controlProps(field)}
              value={values.notes}
              onChange={(e) => set("notes", e.target.value)}
            />
          )}
        </FormField>
        {showContractDate && (
          <FormField
            label="Contract end date (optional)"
            hint="We show a renewal note 30 days before this date."
          >
            {(field) => (
              <DatePicker
                {...controlProps(field)}
                value={values.contractEndDate}
                onValueChange={(next) => set("contractEndDate", next)}
              />
            )}
          </FormField>
        )}
        {children?.(values, edit)}
        {!isIncome && (
          <Checkbox
            checked={values.isEssential}
            label={EDITOR.essential}
            onChange={(e) => set("isEssential", e.target.checked)}
          />
        )}
        <FormActions>
          <Button type="button" variant="ghost" onClick={onClose}>
            {EDITOR.cancel}
          </Button>
          <Button pending={saving} type="submit">
            {EDITOR.save}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );
};
