import type { DraftInvoiceFormProps } from "./DraftInvoiceForm";

const noop = () => undefined;

const FIRST_ENTRY = { id: "22222222-2222-4222-8222-222222222201", hoursWorked: 10, amount: 625 };
const TWO_ENTRIES = [
  FIRST_ENTRY,
  { id: "22222222-2222-4222-8222-222222222202", hoursWorked: 5.5, amount: 440 },
];

export const draftInvoiceFormStates = {
  twoSelected: {
    nextInvoiceNumber: "INV-0005",
    selectedEntries: TWO_ENTRIES,
    vatNumber: "GB123456789",
    paymentTermsDays: 30,
    initialIssueDate: "2026-11-21",
    onSave: noop,
    onCancel: noop,
  },
  noVatNumber: {
    nextInvoiceNumber: "INV-0001",
    selectedEntries: [FIRST_ENTRY],
    vatNumber: null,
    paymentTermsDays: 14,
    initialIssueDate: "2026-11-21",
    onSave: noop,
    onCancel: noop,
  },
  noneSelected: {
    nextInvoiceNumber: "INV-0005",
    selectedEntries: [],
    vatNumber: null,
    paymentTermsDays: 30,
    initialIssueDate: "2026-11-21",
    onSave: noop,
    onCancel: noop,
  },
  offlineWithError: {
    nextInvoiceNumber: "INV-0005",
    selectedEntries: TWO_ENTRIES,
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
