import {
  INVOICE_STATUS_SHOWN,
  INVOICE_STATUS_WARNING,
  invoiceStatusFootnotes,
  invoiceStatusLine,
  invoiceStatusTitle,
  invoiceStatusToggle,
} from "@flump/copy/imports";
import type { ChangeRow } from "@flump/finance-engine/imports";
import { Button, ConfirmDialog } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { useUkRules } from "~/hooks/useUkRules";
import { isFeatureOn } from "~/utils/rollout";
import { body, invoice, invoiceList, line, name } from "./InvoiceStatusDialog.styles";

export interface InvoiceStatusDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The ticked, ready invoices to issue or mark as paid. */
  changes: ReadonlyArray<ChangeRow>;
  /** The same save also adds or edits Self Assessment records. */
  taxRecordsToo?: boolean;
  /** Goes on with `confirmInvoiceStatus: true`. Only this dialog's confirm calls it. */
  onConfirm: () => void | Promise<void>;
  pending?: boolean;
  error?: string | null;
  /** Where focus goes when the dialog closes and its opener is gone (see ConfirmDialog). */
  returnFocusTo?: () => HTMLElement | null;
}

/**
 * The warning before a change set that issues invoices or marks them as paid is saved (owner, 24
 * December 2026): each invoice with its number, client, total, dates and tax year, as plain text.
 */
export const InvoiceStatusDialog: FC<InvoiceStatusDialogProps> = ({
  open,
  onOpenChange,
  changes,
  taxRecordsToo = false,
  onConfirm,
  pending = false,
  error,
  returnFocusTo,
}) => {
  const ukRules = useUkRules();
  const selfAssessmentOn = isFeatureOn(useRolloutFeatures(), "selfAssessment") && ukRules;
  const [all, setAll] = useState(false);
  const shown = all ? changes : changes.slice(0, INVOICE_STATUS_SHOWN);
  return (
    <ConfirmDialog
      cancelLabel="Cancel"
      confirmLabel={INVOICE_STATUS_WARNING.confirm}
      description={
        <div className={body()}>
          <p className={line()}>{INVOICE_STATUS_WARNING.lead}</p>
          <ul className={invoiceList()}>
            {shown.map((row) => (
              <li className={invoice()} key={row.ref}>
                <p className={name()}>{row.title}</p>
                <p className={line()}>{invoiceStatusLine(row, ukRules)}</p>
              </li>
            ))}
          </ul>
          {changes.length > INVOICE_STATUS_SHOWN ? (
            <Button
              aria-expanded={all}
              data-testid="invoice-status-toggle"
              id="invoice-status-toggle"
              onClick={() => setAll(!all)}
              type="button"
              variant="ghost"
            >
              {invoiceStatusToggle(changes.length, all)}
            </Button>
          ) : null}
          {invoiceStatusFootnotes(changes, { selfAssessmentOn, taxRecordsToo }).map((text) => (
            <p className={line()} key={text}>
              {text}
            </p>
          ))}
        </div>
      }
      error={error}
      id="invoice-status-dialog"
      onConfirm={onConfirm}
      onOpenChange={onOpenChange}
      open={open}
      pending={pending}
      pendingLabel="Saving…"
      returnFocusTo={returnFocusTo}
      scope="bulk"
      title={invoiceStatusTitle(changes)}
      tone="danger"
    />
  );
};
