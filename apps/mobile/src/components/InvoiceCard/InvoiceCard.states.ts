import { selectInvoicingPage } from "@flump/finance-engine/invoicing";
import type { InvoicingPageInvoice } from "@flump/finance-engine/invoicing";
import type { InvoiceCardProps } from "./InvoiceCard";

const noop = () => undefined;

const BASE: InvoicingPageInvoice = {
  id: "33333333-3333-4333-8333-333333333301",
  invoiceNumber: "INV-0001",
  status: "draft",
  clientName: "Draft Client Co",
  clientEmail: null,
  clientAddress: null,
  issueDate: "2026-11-15",
  dueDate: "2026-12-15",
  paidDate: null,
  taxYear: "2026/27",
  lineCount: 1,
  totalHours: 3.33,
  subtotal: 333.33,
  vatRatePct: null,
  vatAmount: 0,
  total: 333.33,
  notes: null,
  taxRecordId: null,
  entries: [],
  updatedAt: "2026-11-15T09:00:00.000Z",
};

const INVOICES: Array<InvoicingPageInvoice> = [
  BASE,
  {
    ...BASE,
    id: "33333333-3333-4333-8333-333333333302",
    invoiceNumber: "INV-0002",
    status: "issued",
    clientName: "Albion Retail",
    issueDate: "2026-11-06",
    dueDate: "2026-12-06",
    totalHours: 5,
    subtotal: 400,
    vatRatePct: 20,
    vatAmount: 80,
    total: 480,
    notes: "BACS within 30 days",
  },
  {
    ...BASE,
    id: "33333333-3333-4333-8333-333333333303",
    invoiceNumber: "INV-0003",
    status: "paid",
    clientName: "Northumbrian Co",
    issueDate: "2026-10-10",
    dueDate: "2026-11-09",
    paidDate: "2026-11-20",
    totalHours: 12.5,
    subtotal: 1000,
    vatRatePct: 20,
    vatAmount: 200,
    total: 1200,
  },
  {
    ...BASE,
    id: "33333333-3333-4333-8333-333333333304",
    invoiceNumber: "INV-0004",
    status: "paid",
    clientName: "Synced Client",
    issueDate: "2026-10-01",
    dueDate: "2026-10-31",
    paidDate: "2026-10-20",
    totalHours: 4,
    subtotal: 320,
    total: 320,
    taxRecordId: "44444444-4444-4444-8444-444444444401",
  },
  {
    ...BASE,
    id: "33333333-3333-4333-8333-333333333305",
    invoiceNumber: "INV-0005",
    status: "void",
    clientName: "Cancelled Client",
    issueDate: "2026-10-01",
    dueDate: "2026-10-31",
    lineCount: 0,
    totalHours: 0,
    subtotal: 500,
    total: 500,
  },
];

const cards = selectInvoicingPage(
  {
    invoicePrefix: "INV-",
    nextInvoiceSequence: 6,
    defaultPaymentTermsDays: 30,
    vatNumber: "GB123456789",
  },
  [],
  INVOICES,
  "2026-11-21",
).invoices;

const cardAt = (index: number) => {
  const card = cards[index];
  if (!card) {
    throw new Error(`No invoice card ${index}`);
  }
  return card;
};

const handlers = {
  vatNumber: "GB123456789",
  onEditDraft: noop,
  onIssue: noop,
  onMarkPaid: noop,
  onVoid: noop,
  onRestoreDraft: noop,
  onDeleteDraft: noop,
  onSyncToTax: noop,
  onViewSelfAssessment: noop,
  onSharePdf: noop,
};

/** The issued invoice with one entry that has extra detail, so its PDF can show it. */
const withExtraDetail = (() => {
  const card = cardAt(1);
  return {
    ...card,
    invoice: {
      ...card.invoice,
      entries: [
        {
          id: "22222222-2222-4222-8222-222222222201",
          date: "2026-11-05",
          description: "Design review",
          hoursWorked: 5,
          hourlyRate: 80,
          amount: 400,
          notes: "Reviewed the checkout flow.",
          invoiceId: card.invoice.id,
        },
      ],
    },
  };
})();

export const invoiceCardStates = {
  draft: { ...handlers, card: cardAt(0) },
  issuedWithVat: { ...handlers, card: cardAt(1) },
  paidNotAdded: { ...handlers, card: cardAt(2) },
  paidAdded: { ...handlers, card: cardAt(3) },
  void: { ...handlers, card: cardAt(4) },
  offlineDraft: { ...handlers, card: cardAt(0), offline: true },
  pdfBusy: { ...handlers, card: cardAt(1), pdf: "busy" },
  pdfFailed: { ...handlers, card: cardAt(1), pdf: "failed" },
  extraDetailOff: { ...handlers, card: withExtraDetail, onExtraDetailChange: noop },
  extraDetailOn: {
    ...handlers,
    card: withExtraDetail,
    extraDetail: true,
    onExtraDetailChange: noop,
  },
} satisfies Record<string, InvoiceCardProps>;
