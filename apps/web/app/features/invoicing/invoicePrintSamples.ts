import type {
  InvoicingPageInvoice,
  InvoicingPageWorkLogEntry,
} from "@flump/finance-engine/invoicing";

/** Sample invoices for the print sheet and print dialog stories and tests. Invented names only. */
const entry = (
  id: string,
  date: string,
  description: string,
  hoursWorked: number,
  hourlyRate: number,
  notes: string | null = null,
): InvoicingPageWorkLogEntry => ({
  id,
  date,
  description,
  hoursWorked,
  hourlyRate,
  amount: Math.round(hoursWorked * hourlyRate * 100) / 100,
  clientName: "Example Client Ltd",
  notes,
  invoiceId: "inv-sample",
});

export const sampleSettings = {
  businessName: "Sample Studio",
  businessAddress: "1 Example Street\nSampletown AB1 2CD",
  businessEmail: "hello@sample.example",
  vatNumber: null,
};

/** Every line at £36 an hour: the rate shows once and the table has no Rate column. */
export const oneRateInvoice: InvoicingPageInvoice = {
  id: "inv-sample",
  invoiceNumber: "INV-0001",
  status: "issued",
  clientName: "Example Client Ltd",
  clientEmail: "accounts@client.example",
  clientAddress: "2 Sample Road, Exampleton",
  issueDate: "2026-12-16",
  dueDate: "2027-01-15",
  paidDate: null,
  taxYear: "2026/27",
  lineCount: 3,
  totalHours: 5,
  subtotal: 180,
  vatRatePct: null,
  vatAmount: 0,
  total: 180,
  notes: "Pay by bank transfer and quote INV-0001.",
  taxRecordId: null,
  entries: [
    entry("e1", "2026-12-02", "Checkout fix", 1.5, 36, "Fixed the script loading on checkout."),
    entry("e2", "2026-12-04", "New landing page", 3.25, 36),
    entry("e3", "2026-12-09", "Plugin updates", 0.25, 36, "Monthly updates."),
  ],
};

/** Lines at two rates: the table has a Rate column and no single rate. */
export const mixedRateInvoice: InvoicingPageInvoice = {
  ...oneRateInvoice,
  id: "inv-mixed",
  invoiceNumber: "INV-0002",
  status: "paid",
  paidDate: "2026-12-20",
  lineCount: 2,
  totalHours: 3,
  subtotal: 114,
  vatRatePct: 20,
  vatAmount: 22.8,
  total: 136.8,
  entries: [
    entry("m1", "2026-12-02", "Checkout fix", 1, 36),
    entry("m2", "2026-12-03", "Pricing API", 2, 39, "Built and tested the endpoint."),
  ],
};
