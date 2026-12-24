import type { InvoiceEditFormProps } from "./InvoiceEditForm";

const noop = () => undefined;

export const invoiceEditFormStates = {
  noVat: {
    invoiceNumber: "INV-0001",
    takenInvoiceNumbers: ["INV-0002"],
    initial: { clientName: "Draft Client Co", vatRatePct: null, notes: null },
    onSave: noop,
    onCancel: noop,
  },
  withVatAndNotes: {
    invoiceNumber: "INV-0006",
    takenInvoiceNumbers: ["INV-0002"],
    initial: { clientName: "Albion Retail", vatRatePct: 20, notes: "BACS within 30 days" },
    onSave: noop,
    onCancel: noop,
  },
  offlineWithError: {
    invoiceNumber: "INV-0006",
    takenInvoiceNumbers: ["INV-0002"],
    initial: { clientName: "Albion Retail", vatRatePct: 17.5, notes: null },
    offline: true,
    error:
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    onSave: noop,
    onCancel: noop,
  },
} satisfies Record<string, InvoiceEditFormProps>;
