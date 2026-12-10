import { paidDateTaxYearLine, validatePaidDate } from "@flump/finance-engine/invoicing";
import { Button, controlProps, Dialog, formatDate, FormField, TextInput } from "@repo/ui";
import { useState } from "react";
import type { FC, FormEvent } from "react";
import { markPaidActions, markPaidForm, taxYearLine } from "./MarkPaidDialog.styles";

export interface MarkPaidDialogProps {
  open: boolean;
  /** The invoice being marked; null while nothing has been picked. */
  invoice: { invoiceNumber: string; issueDate: string } | null;
  /**
   * Today in Europe/London, "YYYY-MM-DD", read when the dialog was opened: the default and latest
   * paid date.
   */
  todayIso: string;
  onCancel: () => void;
  onConfirm: (paidDate: string) => void;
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
  onCancel,
  onConfirm,
}) => (
  <Dialog
    id="mark-paid-dialog"
    open={open}
    size="sm"
    title={invoice ? `Mark ${invoice.invoiceNumber} as paid?` : "Mark as paid"}
    description="This cannot be undone, and the paid date cannot be changed afterwards."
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
        onCancel={onCancel}
        onConfirm={onConfirm}
      />
    ) : null}
  </Dialog>
);

interface MarkPaidFormProps {
  issueDate: string;
  todayIso: string;
  onCancel: () => void;
  onConfirm: (paidDate: string) => void;
}

const MarkPaidForm: FC<MarkPaidFormProps> = ({ issueDate, todayIso, onCancel, onConfirm }) => {
  const [paidDate, setPaidDate] = useState(todayIso);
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
    onConfirm(paidDate);
  };

  return (
    <form className={markPaidForm()} noValidate onSubmit={handleSubmit}>
      <FormField
        id="mark-paid-date"
        label="Paid date"
        hint="The date the money reached you."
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
      <p
        id="mark-paid-tax-year"
        data-testid="mark-paid-tax-year"
        className={taxYearLine()}
        aria-live="polite"
      >
        {taxYear}
      </p>
      <div className={markPaidActions()}>
        <Button
          id="mark-paid-cancel"
          data-testid="mark-paid-cancel"
          type="button"
          variant="ghost"
          onClick={onCancel}
        >
          Cancel
        </Button>
        <Button id="mark-paid-confirm" data-testid="mark-paid-confirm" type="submit">
          Mark as paid
        </Button>
      </div>
    </form>
  );
};
