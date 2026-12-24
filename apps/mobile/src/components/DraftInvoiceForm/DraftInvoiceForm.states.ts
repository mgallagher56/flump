import type { InvoicingPageWorkLogEntry } from "@flump/finance-engine/invoicing";
import type { DraftInvoiceFormProps } from "./DraftInvoiceForm";

const noop = () => undefined;

const FIRST_ENTRY: InvoicingPageWorkLogEntry = {
  id: "22222222-2222-4222-8222-222222222201",
  date: "2026-11-18",
  description: "Frontend accessibility pass",
  hoursWorked: 10,
  hourlyRate: 62.5,
  amount: 625,
  clientName: "Britannia Media Ltd",
  invoiceId: null,
};
const TWO_ENTRIES: ReadonlyArray<InvoicingPageWorkLogEntry> = [
  FIRST_ENTRY,
  {
    ...FIRST_ENTRY,
    id: "22222222-2222-4222-8222-222222222202",
    date: "2026-11-17",
    description: "Backend contract wiring",
    hoursWorked: 5.5,
    hourlyRate: 80,
    amount: 440,
  },
];

export const draftInvoiceFormStates = {
  twoSelected: {
    nextInvoiceNumber: "INV-0005",
    takenInvoiceNumbers: ["INV-0004"],
    startFrom: {},
    entries: TWO_ENTRIES,
    vatNumber: "GB123456789",
    paymentTermsDays: 30,
    initialIssueDate: "2026-11-21",
    onSave: noop,
    onCancel: noop,
  },
  noVatNumber: {
    nextInvoiceNumber: "INV-0001",
    takenInvoiceNumbers: ["INV-0004"],
    startFrom: {},
    entries: [FIRST_ENTRY],
    vatNumber: null,
    paymentTermsDays: 14,
    initialIssueDate: "2026-11-21",
    onSave: noop,
    onCancel: noop,
  },
  nothingToBill: {
    nextInvoiceNumber: "INV-0005",
    takenInvoiceNumbers: ["INV-0004"],
    startFrom: {},
    entries: [],
    vatNumber: null,
    paymentTermsDays: 30,
    initialIssueDate: "2026-11-21",
    onSave: noop,
    onCancel: noop,
  },
  offlineWithError: {
    nextInvoiceNumber: "INV-0005",
    takenInvoiceNumbers: ["INV-0004"],
    startFrom: {},
    entries: TWO_ENTRIES,
    vatNumber: "GB123456789",
    paymentTermsDays: 30,
    initialIssueDate: "2026-11-21",
    offline: true,
    error:
      "We did not save this because it was changed somewhere else. The latest version is now loaded. Check it and save again.",
    onSave: noop,
    onCancel: noop,
  },
} satisfies Record<string, DraftInvoiceFormProps>;
