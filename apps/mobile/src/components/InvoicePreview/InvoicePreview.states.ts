import type { InvoicePreviewProps } from "./InvoicePreview";

const noop = () => undefined;

const settings = {
  businessName: "Studio North Ltd",
  businessAddress: "14 King Street\nManchester",
  businessEmail: "billing@studionorth.example",
  vatNumber: "GB123456789",
};

const REVIEW = {
  id: "22222222-2222-4222-8222-222222222201",
  date: "2026-11-05",
  description: "Design review",
  hoursWorked: 5,
  hourlyRate: 80,
  amount: 400,
  clientName: "Albion Retail",
  notes: "Reviewed the checkout flow.",
  invoiceId: "33333333-3333-4333-8333-333333333302",
};
const BUILD = {
  ...REVIEW,
  id: "22222222-2222-4222-8222-222222222202",
  date: "2026-11-06",
  description: "Checkout build",
  hoursWorked: 2.5,
  hourlyRate: 62.5,
  amount: 156.25,
  notes: null,
};

const issued: InvoicePreviewProps = {
  invoice: {
    id: "33333333-3333-4333-8333-333333333302",
    invoiceNumber: "INV-0002",
    status: "issued",
    clientName: "Albion Retail",
    clientEmail: "finance@albion.example",
    clientAddress: "1 High Street\nLeeds",
    issueDate: "2026-11-06",
    dueDate: "2026-12-06",
    paidDate: null,
    taxYear: "2026/27",
    lineCount: 1,
    totalHours: 5,
    subtotal: 400,
    vatRatePct: 20,
    vatAmount: 80,
    total: 480,
    notes: "BACS within 30 days",
    taxRecordId: null,
    entries: [REVIEW],
    updatedAt: "2026-11-06T09:00:00.000Z",
  },
  settings,
  onShare: noop,
  onClose: noop,
};

export const invoicePreviewStates = {
  issued,
  draftWithTwoRates: {
    ...issued,
    invoice: {
      ...issued.invoice,
      status: "draft",
      lineCount: 2,
      totalHours: 7.5,
      subtotal: 556.25,
      vatRatePct: null,
      vatAmount: 0,
      total: 556.25,
      notes: null,
      entries: [{ ...REVIEW, notes: null }, BUILD],
    },
  },
  paid: { ...issued, invoice: { ...issued.invoice, status: "paid", paidDate: "2026-11-20" } },
  void: { ...issued, invoice: { ...issued.invoice, status: "void" } },
  pdfBusy: { ...issued, pdf: "busy" },
  pdfFailed: { ...issued, pdf: "failed" },
} satisfies Record<string, InvoicePreviewProps>;
