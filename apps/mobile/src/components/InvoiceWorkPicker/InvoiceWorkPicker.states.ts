import { MAX_INVOICE_ENTRIES, WORK_LOG_ALL_CLIENTS } from "@flump/finance-engine/invoicing";
import type { InvoicingPageWorkLogEntry } from "@flump/finance-engine/invoicing";
import type { InvoiceWorkPickerProps } from "./InvoiceWorkPicker";

const noop = () => undefined;

const entry = (index: number, over: Partial<InvoicingPageWorkLogEntry> = {}) => ({
  id: `22222222-2222-4222-8222-${String(222_222_222_200 + index)}`,
  date: "2026-11-18",
  description: `Entry ${index}`,
  hoursWorked: 1,
  hourlyRate: 80,
  amount: 80,
  clientName: "Britannia Media Ltd",
  invoiceId: null,
  updatedAt: "2026-11-18T17:00:00.000Z",
  ...over,
});

const PASS = entry(1, {
  description: "Frontend accessibility pass",
  hoursWorked: 10,
  hourlyRate: 62.5,
  amount: 625,
});
const WIRING = entry(2, {
  description: "Backend contract wiring",
  date: "2026-11-19",
  hoursWorked: 5.5,
  amount: 440,
  clientName: null,
});
const MANY = Array.from({ length: MAX_INVOICE_ENTRIES + 1 }, (_, index) => entry(index + 1));

const base = {
  shown: [PASS, WIRING],
  selected: [PASS],
  onSelect: noop,
  filters: { client: WORK_LOG_ALL_CLIENTS, fromDate: "", toDate: "" },
  choices: { clients: ["Britannia Media Ltd"], hasNoClient: true },
  onFiltersChange: noop,
};

export const invoiceWorkPickerStates = {
  oneTicked: base,
  nothingTicked: { ...base, selected: [], missing: true },
  noneMatch: { ...base, shown: [], selected: [] },
  full: { ...base, shown: MANY, selected: MANY.slice(0, MAX_INVOICE_ENTRIES) },
} satisfies Record<string, InvoiceWorkPickerProps>;
