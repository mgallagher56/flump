import { moneyFormat } from "@flump/format";
import { roundHalfUpPence } from "./index.js";
import {
  formatWorkLogHours,
  invoiceLines,
  invoiceVatRateLabel,
  resolveInvoiceNotes,
} from "./page.js";
import type {
  InvoiceStatus,
  InvoicingPageInvoice,
  InvoicingPageSettings,
  InvoicingPageWorkLogEntry,
} from "./page.js";

export const DEFAULT_PRINT_BUSINESS_NAME = "Self-employed invoice";

/**
 * The phone's PDF of one invoice (S23 follow-ups ruling 3): `invoice-INV-0001.pdf`. The prefix is
 * typed by the person, so anything but ASCII letters and digits becomes one hyphen; a number with
 * none left gives `invoice.pdf`. The app checks the name against this shape before it is used.
 */
export function invoicePdfFileName(invoiceNumber: string): string {
  // Built from the letter-and-digit runs, so no pattern ever has to trim hyphens (a trimming
  // pattern is slow on long runs of them).
  let slug = "";
  for (const part of invoiceNumber.split(/[^A-Za-z0-9]/)) {
    if (!part) {
      continue;
    }
    const next = slug ? `${slug}-${part}` : part;
    if (next.length > 60) {
      slug = next.slice(0, 60);
      break;
    }
    slug = next;
  }
  if (slug.endsWith("-")) {
    slug = slug.slice(0, -1);
  }
  return slug ? `invoice-${slug}.pdf` : "invoice.pdf";
}

export interface InvoicePrintLineItem {
  id: string;
  date: string;
  description: string;
  /**
   * The entry's extra detail (its work log notes), trimmed, printed in small text under the
   * description. Null unless the print was asked to show extra detail and the entry has some.
   */
  detail: string | null;
  hoursWorked: number;
  hoursFormatted: string;
  hourlyRate: number;
  /** The line's rate with pence ("£36.00"), for a Rate column (`formatInvoicePrintMoney`). */
  hourlyRateFormatted: string;
  amount: number;
  /** The line's amount with pence ("£180.00"). */
  amountFormatted: string;
}

const invoiceMoneyFormat = () => moneyFormat(2);

/**
 * Money on a printed invoice, web's print sheet and the phone's PDF alike: always pounds and pence
 * ("£36.00", "£1,250.50"), whole pounds included, because an invoice is a document that is
 * reconciled to the penny. Rounded half-up to the penny as invoices round money; a negative shows
 * the hyphen-minus ("-£5.00") and anything that rounds to zero shows "£0.00". The rest of the app
 * keeps `invoicingMoneyFractionDigits` (whole pounds when the value is whole).
 */
export function formatInvoicePrintMoney(value: number): string {
  const pence = roundHalfUpPence(Math.abs(value));
  const sign = value < 0 && pence !== 0 ? "-" : "";
  return `${sign}${invoiceMoneyFormat().format(pence)}`;
}

/**
 * How the invoice shows its hourly rate: `single` when every line bills the same rate (shown once,
 * near the table, with no Rate column), `perLine` when the lines' rates differ (a Rate column),
 * `none` when the invoice has no lines (a void invoice whose lines were not kept).
 */
export type InvoiceRateDisplay =
  | { kind: "single"; hourlyRate: number; hourlyRateFormatted: string }
  | { kind: "perLine" }
  | { kind: "none" };

/** A rate in whole pence, rounded half-up as invoices round money. */
const ratePence = (rate: number) => Math.round(roundHalfUpPence(rate) * 100);

/**
 * Decides how an invoice shows its rate from its lines' hourly rates. Rates are compared in whole
 * pence, so 36 and 36.004 (both £36.00 once rounded) count as the same rate.
 */
export function invoiceRateDisplay(
  lines: ReadonlyArray<Pick<InvoicePrintLineItem, "hourlyRate">>,
): InvoiceRateDisplay {
  const first = lines[0];
  if (!first) {
    return { kind: "none" };
  }
  const firstPence = ratePence(first.hourlyRate);
  return lines.every((line) => ratePence(line.hourlyRate) === firstPence)
    ? {
        kind: "single",
        hourlyRate: roundHalfUpPence(first.hourlyRate),
        hourlyRateFormatted: formatInvoicePrintMoney(first.hourlyRate),
      }
    : { kind: "perLine" };
}

export interface InvoicePrintModel {
  invoiceNumber: string;
  status: InvoiceStatus;
  issueDate: string;
  dueDate: string;
  paidDate: string | null;
  businessName: string;
  businessAddress: string | null;
  businessEmail: string | null;
  vatNumber: string | null;
  clientName: string;
  clientEmail: string | null;
  clientAddress: string | null;
  lines: Array<InvoicePrintLineItem>;
  /** The rate once (no Rate column) or a Rate column (`invoiceRateDisplay`). */
  rate: InvoiceRateDisplay;
  /** Whether any line has extra detail to show, so the "Show extra detail" choice means something. */
  hasExtraDetail: boolean;
  /** The invoice's total hours, to 2 decimal places ("15.25"); null when it has no lines. */
  totalHoursFormatted: string | null;
  subtotal: number;
  showVat: boolean;
  vatRatePct: number | null;
  /** "VAT (20%)" (`invoiceVatRateLabel`); null when the invoice charges no VAT. */
  vatLabel: string | null;
  vatAmount: number;
  total: number;
  /** The subtotal, VAT and total with pence (`formatInvoicePrintMoney`). */
  subtotalFormatted: string;
  vatAmountFormatted: string;
  totalFormatted: string;
  /** The payment details; null on a void invoice, which nobody should pay. */
  notes: string | null;
}

export interface InvoicePrintOptions {
  /** Print each line's extra detail (its work log notes) under its description. Off by default. */
  showExtraDetail?: boolean;
}

/** A line's extra detail, trimmed; null when it has none. */
const lineDetail = (notes: string | null | undefined): string | null => {
  const trimmed = notes?.trim() ?? "";
  return trimmed === "" ? null : trimmed;
};

/** Whether any of these entries has extra detail (non-blank notes) an invoice could show. */
export function invoiceHasExtraDetail(
  entries: ReadonlyArray<Pick<InvoicingPageWorkLogEntry, "notes">>,
): boolean {
  return entries.some((entry) => lineDetail(entry.notes) !== null);
}

/**
 * Builds the printable invoice view model with the business name fallback. Extra detail prints
 * only when `options.showExtraDetail` is set; without it an invoice shows the descriptions alone.
 */
export function buildInvoicePrintModel(
  invoice: InvoicingPageInvoice,
  settings: Pick<
    InvoicingPageSettings,
    "businessName" | "businessAddress" | "businessEmail" | "vatNumber"
  >,
  options: InvoicePrintOptions = {},
): InvoicePrintModel {
  const showExtraDetail = options.showExtraDetail === true;
  const printedLines = invoiceLines(invoice);
  const lines = printedLines.map((line) => ({
    id: line.id,
    date: line.date,
    description: line.description,
    detail: showExtraDetail ? lineDetail(line.notes) : null,
    hoursWorked: line.hoursWorked,
    hoursFormatted: formatWorkLogHours(line.hoursWorked),
    hourlyRate: line.hourlyRate,
    hourlyRateFormatted: formatInvoicePrintMoney(line.hourlyRate),
    amount: line.amount,
    amountFormatted: formatInvoicePrintMoney(line.amount),
  }));
  const vatRatePct = invoice.vatRatePct ?? null;
  return {
    invoiceNumber: invoice.invoiceNumber,
    status: invoice.status,
    issueDate: invoice.issueDate,
    dueDate: invoice.dueDate,
    paidDate: invoice.paidDate || null,
    businessName: settings.businessName ?? DEFAULT_PRINT_BUSINESS_NAME,
    businessAddress: settings.businessAddress || null,
    businessEmail: settings.businessEmail || null,
    vatNumber: settings.vatNumber || null,
    clientName: invoice.clientName,
    clientEmail: invoice.clientEmail || null,
    clientAddress: invoice.clientAddress || null,
    lines,
    rate: invoiceRateDisplay(lines),
    hasExtraDetail: invoiceHasExtraDetail(printedLines),
    // The invoice's own hours total (`calculateInvoiceTotals`, as the invoice card shows it).
    totalHoursFormatted: lines.length > 0 ? formatWorkLogHours(invoice.totalHours) : null,
    subtotal: invoice.subtotal,
    showVat: vatRatePct !== null,
    vatRatePct,
    vatLabel: vatRatePct === null ? null : invoiceVatRateLabel(vatRatePct),
    vatAmount: invoice.vatAmount,
    total: invoice.total,
    subtotalFormatted: formatInvoicePrintMoney(invoice.subtotal),
    vatAmountFormatted: formatInvoicePrintMoney(invoice.vatAmount),
    totalFormatted: formatInvoicePrintMoney(invoice.total),
    notes: resolveInvoiceNotes(invoice)?.text ?? null,
  };
}
