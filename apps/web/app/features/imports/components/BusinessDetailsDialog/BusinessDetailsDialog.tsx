import {
  businessDetailFields,
  formatReviewValue,
  paymentDetailFields,
} from "@flump/finance-engine/imports";
import type { ChangeField, ChangeRow } from "@flump/finance-engine/imports";
import { ConfirmDialog } from "@repo/ui";
import type { FC } from "react";
import {
  AFTER_COLUMN,
  BUSINESS_CONFIRM_LABEL,
  BUSINESS_DIALOG_CHECK,
  BUSINESS_DIALOG_LEAD,
  BUSINESS_DIALOG_TITLE,
  BUSINESS_DIALOG_UNDO,
  BUSINESS_TABLE_CAPTION,
  emptyValueLabel,
  NOW_COLUMN,
  paymentDetailsNote,
  reviewFieldLabel,
} from "../../importCopy";
import {
  body,
  change,
  field,
  fieldList,
  fieldName,
  line,
  values,
  valueText,
} from "./BusinessDetailsDialog.styles";

export interface BusinessDetailsDialogProps {
  open: boolean;
  onOpenChange: (open: boolean) => void;
  /** The ticked, ready changes to the business details. */
  changes: ReadonlyArray<ChangeRow>;
  /** Goes on with `confirmBusinessDetails: true`. Only this dialog's confirm calls it. */
  onConfirm: () => void | Promise<void>;
  pending?: boolean;
  error?: string | null;
  /** Where focus goes when the dialog closes and its opener is gone (see ConfirmDialog). */
  returnFocusTo?: () => HTMLElement | null;
}

const value = (kind: string, f: ChangeField, side: "before" | "after") => (
  <span className={valueText()}>
    {formatReviewValue(f[side], f.format, emptyValueLabel(kind, f.name))}
  </span>
);

/**
 * The warning before a change set that changes the business name, email, address or VAT number
 * is saved (owner decision, 11 December 2026): every invoice prints them, issued and sent ones
 * included, and an AI connection proposed the change. It shows each value now and after, as
 * plain text, and repeats the review page's note when a staged value looks like bank details.
 */
export const BusinessDetailsDialog: FC<BusinessDetailsDialogProps> = ({
  open,
  onOpenChange,
  changes,
  onConfirm,
  pending = false,
  error,
  returnFocusTo,
}) => (
  <ConfirmDialog
    cancelLabel="Cancel"
    confirmLabel={BUSINESS_CONFIRM_LABEL}
    description={
      <div className={body()}>
        <p className={line()}>{BUSINESS_DIALOG_LEAD}</p>
        <p className={line()}>{BUSINESS_DIALOG_CHECK}</p>
        {changes.map((row) => {
          const payment = paymentDetailFields(row);
          return (
            <div className={change()} key={row.ref}>
              {payment.length > 0 ? <p className={line()}>{paymentDetailsNote(payment)}</p> : null}
              {/* Each field at the dialog's full width, now above after, so a VAT number or an
                  address reads as it will print rather than broken up in a narrow column. */}
              <ul aria-label={BUSINESS_TABLE_CAPTION} className={fieldList()}>
                {businessDetailFields(row).map((f) => (
                  <li className={field()} key={f.name}>
                    <p className={fieldName()}>{reviewFieldLabel(row.kind, f.name)}</p>
                    <dl className={values()}>
                      <dt>{NOW_COLUMN}</dt>
                      <dd>{value(row.kind, f, "before")}</dd>
                      <dt>{AFTER_COLUMN}</dt>
                      <dd>{value(row.kind, f, "after")}</dd>
                    </dl>
                  </li>
                ))}
              </ul>
            </div>
          );
        })}
        <p className={line()}>{BUSINESS_DIALOG_UNDO}</p>
      </div>
    }
    error={error}
    id="business-details-dialog"
    onConfirm={onConfirm}
    onOpenChange={onOpenChange}
    open={open}
    pending={pending}
    pendingLabel="Saving…"
    returnFocusTo={returnFocusTo}
    scope="bulk"
    title={BUSINESS_DIALOG_TITLE}
    tone="danger"
  />
);
