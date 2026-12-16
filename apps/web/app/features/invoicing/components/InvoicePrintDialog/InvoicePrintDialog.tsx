import { buildInvoicePrintModel } from "@flump/finance-engine/invoicing";
import type { InvoicingPageInvoice, InvoicingPageSettings } from "@flump/finance-engine/invoicing";
import { Button, Checkbox, Dialog } from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { InvoicePrintSheet } from "../InvoicePrintSheet/InvoicePrintSheet";
import { previewBody } from "./InvoicePrintDialog.styles";

export interface InvoicePrintDialogProps {
  /** The invoice to preview; null while none is open. */
  invoice: InvoicingPageInvoice | null;
  settings: Pick<
    InvoicingPageSettings,
    "businessName" | "businessAddress" | "businessEmail" | "vatNumber"
  >;
  onClose: () => void;
  /** Opens the browser's print dialog, where the invoice can also be saved as a PDF. */
  onPrint?: () => void;
}

const printWindow = () => {
  if (typeof window !== "undefined" && typeof window.print === "function") {
    window.print();
  }
};

const EXTRA_DETAIL_HINT = "Prints each entry's extra detail in small text under its description.";
const NO_EXTRA_DETAIL_HINT = "None of the entries on this invoice has extra detail.";

/**
 * The invoice as it will print, with Print / Save as PDF and Close. "Show extra detail" (off each
 * time the preview opens) adds each line's work log extra detail under its description. Printing
 * prints the sheet alone: it is the page's `data-print-root` (`index.css`).
 */
export const InvoicePrintDialog: FC<InvoicePrintDialogProps> = ({
  invoice,
  settings,
  onClose,
  onPrint = printWindow,
}) => {
  // The invoice whose extra detail is ticked on, so another invoice always opens unticked.
  const [detailFor, setDetailFor] = useState<string | null>(null);
  const showExtraDetail = detailFor === invoice?.id;
  const model = useMemo(
    () => (invoice ? buildInvoicePrintModel(invoice, settings, { showExtraDetail }) : null),
    [invoice, settings, showExtraDetail],
  );
  const close = () => {
    setDetailFor(null);
    onClose();
  };
  return (
    <Dialog
      id="invoice-print-dialog"
      open={model !== null}
      onOpenChange={(next) => (next ? undefined : close())}
      title={model ? `Print invoice ${model.invoiceNumber}` : "Print invoice"}
      description="Check the invoice, then print it or save it as a PDF from the print dialog."
      size="lg"
      footer={
        <>
          <Button
            id="close-print-sheet-btn"
            data-testid="close-print-sheet-btn"
            type="button"
            variant="ghost"
            onClick={close}
          >
            Close
          </Button>
          <Button
            id="print-invoice-now-btn"
            data-testid="print-invoice-now-btn"
            type="button"
            onClick={onPrint}
          >
            Print / Save as PDF
          </Button>
        </>
      }
    >
      {model ? (
        <div className={previewBody()}>
          <Checkbox
            id="print-show-extra-detail"
            data-testid="print-show-extra-detail"
            checked={showExtraDetail}
            label="Show extra detail"
            hint={model.hasExtraDetail ? EXTRA_DETAIL_HINT : NO_EXTRA_DETAIL_HINT}
            onChange={(e) => setDetailFor(e.target.checked ? (invoice?.id ?? null) : null)}
          />
          <InvoicePrintSheet model={model} />
        </div>
      ) : null}
    </Dialog>
  );
};
