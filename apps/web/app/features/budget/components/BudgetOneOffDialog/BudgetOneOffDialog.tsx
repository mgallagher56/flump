import { DATES } from "@flump/copy/budget";
import { ONE_OFF, oneOffPreview, oneOffProblemText } from "@flump/copy/budgetBills";
import { budgetRowMonthly, oneOffDraftProblems, oneOffFromDraft } from "@flump/finance-engine";
import type {
  BudgetMonth,
  OneOffDraft,
  OneOffDraftProblem,
  OneOffValues,
} from "@flump/finance-engine";
import {
  Button,
  controlProps,
  CurrencyInput,
  Dialog,
  FormActions,
  FormField,
  InlineAlert,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import type { BudgetEntry } from "~/types/budget";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { oneOffForm, oneOffPreviewText } from "./BudgetOneOffDialog.styles";

export interface BudgetOneOffDialogProps {
  entryName: string;
  isIncome: boolean;
  initial: OneOffDraft;
  share?: Partial<Pick<BudgetEntry, "ownership" | "sharePercent">>;
  /** This month. */
  today: BudgetMonth;
  onSave: (values: OneOffValues) => Promise<boolean>;
  onClose: () => void;
}

const FIELD_ID: Record<OneOffDraftProblem, string> = {
  amount: "budget-one-off-amount",
  dueMonth: "budget-one-off-due-month",
  fromMonth: "budget-one-off-from-month",
  fromAfterDue: "budget-one-off-from-month",
};

export const BudgetOneOffDialog: FC<BudgetOneOffDialogProps> = ({
  entryName,
  isIncome,
  initial,
  share,
  today,
  onSave,
  onClose,
}) => {
  const [draft, setDraft] = useState(initial);
  const [checked, setChecked] = useState(false);
  const [failed, setFailed] = useState(false);
  const [saving, setSaving] = useState(false);
  const problems = oneOffDraftProblems(draft, isIncome);
  const errorFor = (...kinds: Array<OneOffDraftProblem>) => {
    const problem = checked ? kinds.find((kind) => problems.includes(kind)) : undefined;
    return problem && oneOffProblemText(problem);
  };
  const values = oneOffFromDraft(draft, isIncome);

  const edit = (update: Partial<OneOffDraft>) => setDraft((prev) => ({ ...prev, ...update }));

  const submit = async (event: FormEvent) => {
    event.preventDefault();
    event.stopPropagation();
    if (saving) {
      return;
    }
    setChecked(true);
    if (!values) {
      const [first] = problems;
      document.getElementById(first ? FIELD_ID[first] : "")?.focus();
      return;
    }
    setSaving(true);
    setFailed(false);
    const saved = await onSave(values);
    setSaving(false);
    if (saved) {
      onClose();
    } else {
      setFailed(true);
    }
  };

  return (
    <Dialog
      id="budget-one-off-dialog"
      open
      title={ONE_OFF.title(entryName, isIncome)}
      onOpenChange={(open) => {
        if (!open) {
          onClose();
        }
      }}
    >
      <form className={oneOffForm()} noValidate onSubmit={(event) => void submit(event)}>
        <FormField
          error={errorFor("amount")}
          hint={isIncome ? ONE_OFF.incomeHint : undefined}
          id={FIELD_ID.amount}
          label={ONE_OFF.total}
        >
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              value={draft.amount}
              onValueChange={(amount) => edit({ amount })}
            />
          )}
        </FormField>
        <BudgetMonthField
          ahead
          emptyLabel={DATES.chooseMonth}
          error={errorFor("dueMonth")}
          id="budget-one-off-due"
          label={isIncome ? ONE_OFF.arrives : ONE_OFF.due}
          today={today}
          value={draft.dueMonth}
          onChange={(dueMonth) => edit({ dueMonth })}
        />
        {isIncome ? null : (
          <BudgetMonthField
            ahead
            emptyLabel={DATES.chooseMonth}
            error={errorFor("fromMonth", "fromAfterDue")}
            id="budget-one-off-from"
            info={ONE_OFF.fromInfo}
            label={ONE_OFF.from}
            today={today}
            value={draft.fromMonth}
            onChange={(fromMonth) => edit({ fromMonth })}
          />
        )}
        <p
          aria-live="polite"
          className={oneOffPreviewText()}
          data-testid="budget-one-off-preview"
          id="budget-one-off-preview"
        >
          {values?.startMonth && values.endMonth
            ? oneOffPreview(
                budgetRowMonthly({ ...share, ...values }),
                values.startMonth,
                values.endMonth,
              )
            : null}
        </p>
        {failed ? <InlineAlert tone="danger">{ONE_OFF.saveFailed}</InlineAlert> : null}
        <FormActions>
          <Button type="button" variant="ghost" onClick={onClose}>
            Cancel
          </Button>
          <Button
            data-testid="budget-one-off-save"
            id="budget-one-off-save"
            pending={saving}
            type="submit"
          >
            {ONE_OFF.save}
          </Button>
        </FormActions>
      </form>
    </Dialog>
  );
};
