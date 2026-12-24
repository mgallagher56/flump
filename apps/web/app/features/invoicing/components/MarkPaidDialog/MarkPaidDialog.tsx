import {
  CHANGE_PAID_DATE_FORM,
  changePaidDateTitle,
  MARK_PAID_FORM,
  markPaidTitle,
  movedInSelfAssessment,
  NOT_ADDED_TO_SELF_ASSESSMENT,
  otherSelfEmployedIncomeLine,
} from "@flump/copy/invoicing";
import {
  getUkTaxYearForDate,
  paidDateTaxYearLine,
  validatePaidDate,
} from "@flump/finance-engine/invoicing";
import {
  Button,
  Checkbox,
  controlProps,
  DatePicker,
  Dialog,
  FormActions,
  formatDate,
  FormField,
  InlineAlert,
} from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { markPaidForm, otherIncomeText, taxYearLine } from "./MarkPaidDialog.styles";

export interface MarkPaidDialogProps {
  open: boolean;
  /** The invoice being marked; null while nothing has been picked. */
  invoice: { invoiceNumber: string; issueDate: string } | null;
  /** Set for an invoice that is already paid: the dialog changes its paid date instead. */
  payment?: {
    paidDate: string;
    /** The date of the income it added to Self Assessment, or null when it added none. */
    recordDate: string | null;
  } | null;
  /**
   * Tax years where Self Assessment has self-employed income that no invoice added; null when it
   * could not be read.
   */
  otherIncomeTaxYears: ReadonlyArray<string> | null;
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
   * The paid date, and whether to add the invoice to Self Assessment in the same save. Ticked by
   * default, unless that tax year already has (or may have) other self-employed income.
   */
  onConfirm: (paidDate: string, addToSelfAssessment: boolean) => void;
}

const formatIssueDate = (iso: string) => formatDate(iso, { placeholder: iso });

/**
 * Asks for the paid date before an issued invoice is marked as paid (S23 follow-ups, rulings 1
 * and 2), or for the new date of one already paid. The engine's validatePaidDate gives the
 * field line; the backend applies the same check.
 * As every invoicing write on the page, Mark as paid closes the dialog at once and a refusal shows
 * as the action line above the tabs, so the dialog has no pending state of its own.
 */
export const MarkPaidDialog: FC<MarkPaidDialogProps> = ({
  open,
  invoice,
  payment = null,
  otherIncomeTaxYears,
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
    title={
      invoice
        ? (payment ? changePaidDateTitle : markPaidTitle)(invoice.invoiceNumber)
        : MARK_PAID_FORM.confirm
    }
    description={payment ? CHANGE_PAID_DATE_FORM.message : MARK_PAID_FORM.message}
    onOpenChange={(next) => {
      if (!next) {
        onCancel();
      }
    }}
  >
    {open && invoice ? (
      <MarkPaidForm
        issueDate={invoice.issueDate}
        payment={payment}
        otherIncomeTaxYears={otherIncomeTaxYears}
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
  payment: NonNullable<MarkPaidDialogProps["payment"]> | null;
  otherIncomeTaxYears: ReadonlyArray<string> | null;
  todayIso: string;
  ukRules: boolean;
  selfAssessmentOn: boolean;
  onCancel: () => void;
  onConfirm: (paidDate: string, addToSelfAssessment: boolean) => void;
}

const MarkPaidForm: FC<MarkPaidFormProps> = ({
  issueDate,
  payment,
  otherIncomeTaxYears,
  todayIso,
  ukRules,
  selfAssessmentOn,
  onCancel,
  onConfirm,
}) => {
  const [paidDate, setPaidDate] = useState(payment?.paidDate ?? todayIso);
  // Null until the person ticks or unticks it: until then it follows the paid date's tax year.
  const [pickedAdd, setPickedAdd] = useState<boolean | null>(null);
  // As the page's other invoicing fields: the line shows on a submit and clears on the next edit.
  const [shownLine, setShownLine] = useState<string | null>(null);
  const dateLine = validatePaidDate(paidDate, issueDate, todayIso, formatIssueDate);
  const fieldLine =
    dateLine ?? (paidDate === payment?.paidDate ? CHANGE_PAID_DATE_FORM.sameDate : null);
  const taxYear = dateLine ? null : getUkTaxYearForDate(paidDate);
  const recordTaxYear = payment?.recordDate ? getUkTaxYearForDate(payment.recordDate) : null;
  const canAdd = selfAssessmentOn && payment === null;
  const goesIntoYear = canAdd || (ukRules && recordTaxYear !== null && recordTaxYear !== taxYear);
  const otherIncomeLine =
    taxYear && goesIntoYear ? otherSelfEmployedIncomeLine(taxYear, otherIncomeTaxYears) : null;
  const addToSelfAssessment = canAdd && (pickedAdd ?? otherIncomeLine === null);

  const handleSubmit = (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (fieldLine) {
      setShownLine(fieldLine);
      return;
    }
    onConfirm(paidDate, addToSelfAssessment);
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
          <DatePicker
            {...controlProps(field)}
            clearable={false}
            min={issueDate}
            max={todayIso}
            value={paidDate}
            onValueChange={(next) => {
              setPaidDate(next);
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
          {taxYear ? paidDateTaxYearLine(paidDate) : null}
          {taxYear && recordTaxYear ? ` ${movedInSelfAssessment(recordTaxYear, taxYear)}` : null}
        </p>
      ) : null}
      {otherIncomeLine ? (
        <InlineAlert
          id="mark-paid-other-income"
          data-testid="mark-paid-other-income"
          tone="warning"
        >
          <span className={otherIncomeText()}>
            {otherIncomeLine}
            {canAdd && !addToSelfAssessment ? ` ${NOT_ADDED_TO_SELF_ASSESSMENT}` : null}
          </span>
        </InlineAlert>
      ) : null}
      {canAdd ? (
        <Checkbox
          id="mark-paid-add-to-tax"
          data-testid="mark-paid-add-to-tax"
          checked={addToSelfAssessment}
          label={MARK_PAID_FORM.addToSelfAssessmentLabel}
          hint={MARK_PAID_FORM.addToSelfAssessmentHint}
          onChange={(e) => setPickedAdd(e.target.checked)}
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
          {payment ? CHANGE_PAID_DATE_FORM.confirm : MARK_PAID_FORM.confirm}
        </Button>
      </FormActions>
    </form>
  );
};
