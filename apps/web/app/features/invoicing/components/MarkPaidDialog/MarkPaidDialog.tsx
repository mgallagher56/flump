import { MARK_PAID_FORM, markPaidTitle } from "@flump/copy/invoicing";
import { paidDateTaxYearLine, validatePaidDate } from "@flump/finance-engine/invoicing";
import {
  Button,
  Checkbox,
  controlProps,
  Dialog,
  FormActions,
  formatDate,
  FormField,
  TextInput,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { markPaidForm, taxYearLine } from "./MarkPaidDialog.styles";

export interface MarkPaidDialogProps {
  open: boolean;
  /** The invoice being marked; null while nothing has been picked. */
  invoice: { invoiceNumber: string; issueDate: string } | null;
  /**
   * Today in Europe/London, "YYYY-MM-DD", read when the dialog was opened: the default and latest
   * paid date.
   */
  todayIso: string;
  /** False outside the UK: no tax year line. */
  ukRules?: boolean;
  /** False while Self Assessment is closed to the person: nothing is added to it. */
  selfAssessmentOn?: boolean;
  onCancel: () => void;
  /**
   * The paid date, and whether to add the invoice to Self Assessment in the same save (ticked by
   * default; the backend adds it in the same transaction as the paid status).
   */
  onConfirm: (paidDate: string, addToSelfAssessment: boolean) => void;
}

const formatIssueDate = (iso: string) => formatDate(iso, { placeholder: iso });

/**
 * Asks for the paid date before an issued invoice is marked as paid (S23 follow-ups, rulings 1
 * and 2). The engine's validatePaidDate gives the field line; the backend applies the same check.
 * As every invoicing write on the page, Mark as paid closes the dialog at once and a refusal shows
 * as the action line above the tabs, so the dialog has no pending state of its own.
 */
export const MarkPaidDialog: FC<MarkPaidDialogProps> = ({
  open,
  invoice,
  todayIso,
  ukRules = true,
  selfAssessmentOn = true,
  onCancel,
  onConfirm,
}) => (
  <Dialog
    id="mark-paid-dialog"
    open={open}
    size="sm"
    title={invoice ? markPaidTitle(invoice.invoiceNumber) : MARK_PAID_FORM.confirm}
    description={MARK_PAID_FORM.message}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    {open && invoice ? (
      <MarkPaidForm
        issueDate={invoice.issueDate}
        todayIso={todayIso}
        ukRules={ukRules}
        selfAssessmentOn={selfAssessmentOn}
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    ) : null}
  </Dialog>
);

interface MarkPaidFormProps {
  issueDate: string;
  todayIso: string;
  ukRules: boolean;
  selfAssessmentOn: boolean;
  onCancel: () => void;
  onConfirm: (paidDate: string, addToSelfAssessment: boolean) => void;
}

const MarkPaidForm: FC<MarkPaidFormProps> = ({
  issueDate,
  todayIso,
  ukRules,
  selfAssessmentOn,
  onCancel,
  onConfirm,
}) => {
  const [paidDate, setPaidDate] = useState(todayIso);
  const [addToSelfAssessment, setAddToSelfAssessment] = useState(true);
  // As the page's other invoicing fields: the line shows on a submit and clears on the next edit.
  const [shownLine, setShownLine] = useState<string | null>(null);
  const fieldLine = validatePaidDate(paidDate, issueDate, todayIso, formatIssueDate);
  const taxYear = fieldLine ? null : paidDateTaxYearLine(paidDate);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (fieldLine) {
      setShownLine(fieldLine);
      return;
    }
    onConfirm(paidDate, selfAssessmentOn && addToSelfAssessment);
  };

  return (
    <form className={markPaidForm()} noValidate onSubmit={handleSubmit}>
      <FormField
        id="mark-paid-date"
        label={MARK_PAID_FORM.paidDateLabel}
        hint={MARK_PAID_FORM.paidDateHint}
        error={shownLine ?? undefined}
        required
      >
        {(field) => (
          <TextInput
            {...controlProps(field)}
            data-testid="mark-paid-date"
            type="date"
            min={issueDate}
            max={todayIso}
            value={paidDate}
            onChange={(e) => {
              setPaidDate(e.target.value);
              setShownLine(null);
            }}
          />
        )}
      </FormField>
      {ukRules ? (
        <p
          id="mark-paid-tax-year"
          data-testid="mark-paid-tax-year"
          className={taxYearLine()}
          aria-live="polite"
        >
          {taxYear}
        </p>
      ) : null}
      {selfAssessmentOn ? (
        <Checkbox
          id="mark-paid-add-to-tax"
          data-testid="mark-paid-add-to-tax"
          checked={addToSelfAssessment}
          label={MARK_PAID_FORM.addToSelfAssessmentLabel}
          hint={MARK_PAID_FORM.addToSelfAssessmentHint}
          onChange={(e) => setAddToSelfAssessment(e.target.checked)}
        />
      ) : null}
      <FormActions>
        <Button
          id="mark-paid-cancel"
          data-testid="mark-paid-cancel"
          type="button"
          variant="ghost"
          onClick={onCancel}
        >
          {MARK_PAID_FORM.cancel}
        </Button>
        <Button id="mark-paid-confirm" data-testid="mark-paid-confirm" type="submit">
          {MARK_PAID_FORM.confirm}
        </Button>
      </FormActions>
    </form>
  );
};
