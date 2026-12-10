/**
 * The HTML behind the phone's PDF of one invoice (S23 follow-ups ruling 3): exactly web's print
 * sheet (`InvoicingWorkspace.tsx`), from the engine's `buildInvoicePrintModel`, without its "Print
 * preview" bar. Every typed value is HTML-escaped; there are no scripts and no remote resources (a
 * Content-Security-Policy that allows inline styles only says so to the web view as well); money
 * and dates go through `@flump/format`, as on the screen. The styles are plain inline CSS with no
 * colours, so the PDF prints in black on white whatever the app's theme.
 */
import { invoicingMoneyFractionDigits } from "@flump/finance-engine/invoicing";
import type { InvoicePrintModel } from "@flump/finance-engine/invoicing";
import { formatCurrency, formatDate } from "@flump/format";
import { INVOICE_PDF, INVOICE_STATUS_LABELS, vatRateLabel } from "../copy/invoicing";

const ESCAPES = {
  "&": "&amp;",
  "<": "&lt;",
  ">": "&gt;",
  '"': "&quot;",
  "'": "&#39;",
} as const;

const isEscaped = (char: string): char is keyof typeof ESCAPES => Object.hasOwn(ESCAPES, char);

/** Escapes text for an HTML text node or a quoted attribute. */
export function escapeHtml(text: string): string {
  return text.replaceAll(/[&<>"']/g, (char) => (isEscaped(char) ? ESCAPES[char] : char));
}

const money = (value: number) =>
  escapeHtml(formatCurrency(value, "GBP", { fractionDigits: invoicingMoneyFractionDigits(value) }));
const date = (iso: string) => escapeHtml(formatDate(iso, { placeholder: iso }));

/** A label and an escaped value, as web's `Status: Paid` lines. */
const labelled = (label: string, valueHtml: string) =>
  `<div class="helper">${escapeHtml(label)} ${valueHtml}</div>`;

const optionalLine = (value: string | null) =>
  value ? `<div class="helper">${escapeHtml(value)}</div>` : "";

const STYLES = `
@page { size: A4; margin: 15mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: -apple-system, "Helvetica Neue", Roboto, Arial, sans-serif; font-size: 11pt; line-height: 1.4; }
h1 { margin: 0 0 4pt; font-size: 16pt; }
.title { font-size: 13pt; font-weight: 600; margin: 0 0 4pt; }
.label { font-size: 9pt; font-weight: 600; text-transform: uppercase; letter-spacing: 0.04em; }
.helper { white-space: pre-line; }
.columns { display: flex; justify-content: space-between; gap: 24pt; margin-bottom: 18pt; }
.bill-to { margin-bottom: 18pt; }
table { width: 100%; border-collapse: collapse; margin-bottom: 18pt; }
th, td { text-align: left; padding: 6pt 4pt; border-bottom: 1px solid currentColor; vertical-align: top; }
th { font-size: 9pt; }
td.description { white-space: pre-line; }
.num { font-variant-numeric: tabular-nums; white-space: nowrap; }
.totals { margin-left: auto; width: 50%; margin-bottom: 18pt; }
.total-row { display: flex; justify-content: space-between; padding: 3pt 0; }
`;

/** One invoice as a self-contained HTML page for expo-print. */
export function buildInvoicePdfHtml(model: InvoicePrintModel): string {
  const rows = model.lines
    .map(
      (line) =>
        `<tr><td class="num">${date(line.date)}</td>` +
        `<td class="description">${escapeHtml(line.description)}</td>` +
        `<td class="num">${escapeHtml(line.hoursFormatted)}</td>` +
        `<td class="num">${money(line.hourlyRate)}</td>` +
        `<td class="num">${money(line.amount)}</td></tr>`,
    )
    .join("");

  const vatRow =
    model.showVat && model.vatRatePct != null
      ? `<div class="total-row"><span>${escapeHtml(vatRateLabel(model.vatRatePct))}</span>` +
        `<span class="num">${money(model.vatAmount)}</span></div>`
      : "";

  const title = `${INVOICE_PDF.invoice} ${model.invoiceNumber}`;

  return [
    "<!DOCTYPE html>",
    '<html lang="en-GB">',
    "<head>",
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${STYLES}</style>`,
    "</head>",
    "<body>",
    '<div class="columns">',
    "<div>",
    `<h1>${escapeHtml(model.businessName)}</h1>`,
    optionalLine(model.businessAddress),
    optionalLine(model.businessEmail),
    model.vatNumber ? labelled(INVOICE_PDF.vatNumber, escapeHtml(model.vatNumber)) : "",
    "</div>",
    "<div>",
    `<div class="title">${escapeHtml(title)}</div>`,
    labelled(INVOICE_PDF.status, escapeHtml(INVOICE_STATUS_LABELS[model.status])),
    labelled(INVOICE_PDF.issueDate, date(model.issueDate)),
    labelled(INVOICE_PDF.dueDate, date(model.dueDate)),
    model.paidDate ? labelled(INVOICE_PDF.paidDate, date(model.paidDate)) : "",
    "</div>",
    "</div>",
    '<div class="bill-to">',
    `<div class="label">${escapeHtml(INVOICE_PDF.billTo)}</div>`,
    `<div class="title">${escapeHtml(model.clientName)}</div>`,
    optionalLine(model.clientEmail),
    optionalLine(model.clientAddress),
    "</div>",
    "<table>",
    "<thead><tr>",
    `<th>${escapeHtml(INVOICE_PDF.date)}</th>`,
    `<th>${escapeHtml(INVOICE_PDF.description)}</th>`,
    `<th>${escapeHtml(INVOICE_PDF.hours)}</th>`,
    `<th>${escapeHtml(INVOICE_PDF.rate)}</th>`,
    `<th>${escapeHtml(INVOICE_PDF.amount)}</th>`,
    "</tr></thead>",
    `<tbody>${rows}</tbody>`,
    "</table>",
    '<div class="totals">',
    `<div class="total-row"><span>${escapeHtml(INVOICE_PDF.subtotal)}</span>` +
      `<span class="num">${money(model.subtotal)}</span></div>`,
    vatRow,
    `<div class="total-row"><strong>${escapeHtml(INVOICE_PDF.total)}</strong>` +
      `<strong class="num">${money(model.total)}</strong></div>`,
    "</div>",
    model.notes ? labelled(INVOICE_PDF.paymentNotes, escapeHtml(model.notes)) : "",
    "</body>",
    "</html>",
  ]
    .filter((part) => part !== "")
    .join("\n");
}
