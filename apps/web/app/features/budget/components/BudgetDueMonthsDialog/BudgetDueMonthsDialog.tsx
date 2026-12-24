import { calendarMonthName } from "@flump/copy/budget";
import { DUE_MONTHS } from "@flump/copy/budgetBills";
import { toggleDueMonth } from "@flump/finance-engine";
import { Button, Dialog, FormActions, InlineAlert } from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { dueMonthsForm, monthButton } from "./BudgetDueMonthsDialog.styles";

export interface BudgetDueMonthsDialogProps {
  entryName: string;
  initial: ReadonlyArray<number>;
  onSave: (dueMonths: Array<number>) => Promise<boolean>;
  onClose: () => void;
}

const MONTHS = Array.from({ length: 12 }, (_, index) => index + 1);

export const BudgetDueMonthsDialog: FC<BudgetDueMonthsDialogProps> = ({
  entryName,
  initial,
  onSave,
  onClose,
}) => {
  const slots = dueMonthsForm();
  const [picked, setPicked] = useState([...initial]);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (saving) {
      return;
    }
    setSaving(true);
    setFailed(false);
    const saved = await onSave(picked);
    setSaving(false);
    if (saved) {
      onClose();
    } else {
      setFailed(true);
    }
  };

  return (
    <Dialog
      description={DUE_MONTHS.description}
      id="budget-due-months-dialog"
      open
      title={DUE_MONTHS.title(entryName)}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <form className={slots.root} noValidate onSubmit={(event) => void submit(event)}>
        <fieldset aria-describedby="budget-due-months-hint" className={slots.months}>
          <legend className={slots.legend}>{DUE_MONTHS.label}</legend>
          <p className={slots.hint} id="budget-due-months-hint">
            {DUE_MONTHS.hint}
          </p>
          <div className={slots.grid}>
            {MONTHS.map((month) => (
              <button
                key={month}
                aria-pressed={picked.includes(month)}
                className={monthButton({ picked: picked.includes(month) })}
                data-testid={`budget-due-month-${month}`}
                id={`budget-due-month-${month}`}
                type="button"
                onClick={() => setPicked((prev) => toggleDueMonth(prev, month))}
              >
                {calendarMonthName(month)}
              </button>
            ))}
          </div>
        </fieldset>
        {failed ? <InlineAlert tone="danger">{DUE_MONTHS.saveFailed}</InlineAlert> : null}
        <FormActions>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-testid="budget-due-months-save"
            id="budget-due-months-save"
            pending={saving}
            type="submit"
          >
            {DUE_MONTHS.save}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );
};
