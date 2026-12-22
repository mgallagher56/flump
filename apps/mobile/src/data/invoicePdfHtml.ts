import {
  INVOICE_PDF,
  INVOICE_STATUS_LABELS,
  ratePerHour,
  subtotalWithHours,
} from "@flump/copy/invoicing";
/**
 * The HTML behind the phone's PDF of one invoice (S23 follow-ups ruling 3): web's print sheet
 * (`InvoicePrintSheet.tsx`, layout A) from the engine's `buildInvoicePrintModel`: the rate once when
 * every line shares it, a Rate column when they differ, and each line's extra detail only when the
 * person turned on "Show extra detail". Every typed value is HTML-escaped; there are no scripts
 * and no remote resources (a Content-Security-Policy that allows inline styles only says so to the
 * web view as well). Money comes formatted from the print model, with pence as on web's sheet
 * (`formatInvoicePrintMoney`), as does the VAT row's label (`invoiceVatRateLabel`); dates go
 * through `@flump/format`, as on the screen. The colours are the printed document's tokens, the
 * same in both themes, so the PDF prints black on white whatever the app's theme.
 */
import type { InvoicePrintModel } from "@flump/finance-engine/invoicing";
import { formatDate } from "@flump/format";
import { light } from "@flump/tokens/native";
import type { ColorKey } from "@flump/tokens/native";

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

const date = (iso: string) => escapeHtml(formatDate(iso, { placeholder: iso }));

type DocumentColour = Extract<ColorKey, `material.document.${string}`>;

/**
 * A printed document colour. A missing token throws, so a renamed or dropped token fails the
 * tests and development at once instead of writing `undefined` into the stylesheet. The page's
 * styles are built per PDF, so in a release build the throw is the share's own failure line
 * ("We could not prepare that PDF"), never a broken PDF or a screen that cannot load.
 */
export function documentColour(
  key: DocumentColour,
  colours: Readonly<Partial<Record<string, string>>> = light.colors,
): string {
  const value = colours[key];
  if (typeof value !== "string" || value === "") {
    throw new Error(`Missing printed document colour token: ${key}`);
  }
  return value;
}

const optionalLine = (value: string | null, className = "muted") =>
  value ? `<div class="${className}">${escapeHtml(value)}</div>` : "";

/** A term and its escaped value in the facts beside the client. */
const fact = (term: string, valueHtml: string) =>
  `<div><dt>${escapeHtml(term)}</dt><dd>${valueHtml}</dd></div>`;

/*
 * Layout A ("Classic", the owner's pick, as web's InvoicePrintSheet): the printed document's paper
 * and ink tokens (the same in both themes), so the PDF prints black on white whatever the app's
 * theme.
 */
const buildStyles = () => {
  const paper = documentColour("material.document.paper");
  const ink = documentColour("material.document.ink");
  const inkMuted = documentColour("material.document.inkMuted");
  const rule = documentColour("material.document.rule");
  const ruleStrong = documentColour("material.document.ruleStrong");
  return `
@page { size: A4; margin: 14mm 16mm; }
* { box-sizing: border-box; }
body { margin: 0; font-family: -apple-system, "Helvetica Neue", Roboto, Arial, sans-serif; font-size: 10pt; line-height: 1.5; color: ${ink}; background: ${paper}; font-variant-numeric: tabular-nums; }
.header { display: flex; justify-content: space-between; align-items: flex-start; gap: 18pt; padding-bottom: 14pt; border-bottom: 1px solid ${ruleStrong}; margin-bottom: 18pt; }
.business { margin: 0 0 2pt; font-size: 14pt; font-weight: 700; }
.title { text-align: right; }
h1 { margin: 0 0 2pt; font-size: 20pt; }
.number { font-weight: 600; }
.muted, dt, th, .detail, .quiet { color: ${inkMuted}; }
.muted { white-space: pre-line; }
.label, dt, th { font-size: 8.5pt; font-weight: 500; }
.details { display: flex; gap: 18pt; margin-bottom: 18pt; }
.details > * { flex: 1 1 0; }
.client { font-weight: 600; font-size: 11pt; }
dl { margin: 0; display: grid; grid-template-columns: 1fr 1fr; gap: 8pt 12pt; align-content: start; }
dd { margin: 0; font-weight: 600; }
table { width: 100%; border-collapse: collapse; margin-bottom: 14pt; }
th { text-align: left; padding: 0 8pt 6pt 0; border-bottom: 1.5px solid ${ruleStrong}; }
td { text-align: left; padding: 6pt 8pt 6pt 0; border-bottom: 1px solid ${rule}; vertical-align: top; }
th:last-child, td:last-child { padding-right: 0; }
tr { break-inside: avoid; }
.num { text-align: right; white-space: nowrap; }
.description { white-space: pre-line; }
.detail { font-size: 8.5pt; white-space: pre-line; }
.totals { display: block; margin-left: auto; width: 45%; margin-bottom: 18pt; break-inside: avoid; }
.totals dt, .totals dd { margin: 0; font-size: inherit; font-weight: inherit; color: inherit; }
.total-row { display: flex; justify-content: space-between; padding: 2pt 0; color: ${inkMuted}; }
.grand { color: ${ink}; font-weight: 700; font-size: 12pt; border-top: 1px solid ${ruleStrong}; margin-top: 3pt; padding-top: 4pt; }
.payment { padding-top: 10pt; border-top: 1px solid ${rule}; break-inside: avoid; }
`;
};

/** One invoice as a self-contained HTML page for expo-print. */
export function buildInvoicePdfHtml(model: InvoicePrintModel): string {
  const rateColumn = model.rate.kind === "perLine";
  const rows = model.lines
    .map((line) => {
      const detail = line.detail ? `<div class="detail">${escapeHtml(line.detail)}</div>` : "";
      const rate = rateColumn
        ? `<td class="num quiet">${escapeHtml(line.hourlyRateFormatted)}</td>`
        : "";
      return [
        `<tr><td class="quiet">${date(line.date)}</td>`,
        `<td><div class="description">${escapeHtml(line.description)}</div>${detail}</td>`,
        `<td class="num quiet">${escapeHtml(line.hoursFormatted)}</td>`,
        rate,
        `<td class="num">${escapeHtml(line.amountFormatted)}</td></tr>`,
      ].join("");
    })
    .join("");

  const paid = model.status === "paid";
  const showStatus = model.status === "draft" || model.status === "void";
  const vatRow = model.vatLabel
    ? `<div class="total-row"><dt>${escapeHtml(model.vatLabel)}</dt>` +
      `<dd class="num">${escapeHtml(model.vatAmountFormatted)}</dd></div>`
    : "";
  const subtotal =
    model.totalHoursFormatted === null
      ? INVOICE_PDF.subtotal
      : subtotalWithHours(model.totalHoursFormatted);

  const title = `${INVOICE_PDF.invoice} ${model.invoiceNumber}`;

  return [
    "<!DOCTYPE html>",
    '<html lang="en-GB">',
    "<head>",
    '<meta charset="utf-8">',
    `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; style-src 'unsafe-inline'">`,
    '<meta name="viewport" content="width=device-width, initial-scale=1">',
    `<title>${escapeHtml(title)}</title>`,
    `<style>${buildStyles()}</style>`,
    "</head>",
    "<body>",
    '<div class="header">',
    "<div>",
    `<div class="business">${escapeHtml(model.businessName)}</div>`,
    optionalLine(model.businessAddress),
    optionalLine(model.businessEmail),
    model.vatNumber ? optionalLine(`${INVOICE_PDF.vatNumber} ${model.vatNumber}`) : "",
    "</div>",
    '<div class="title">',
    `<h1>${escapeHtml(INVOICE_PDF.invoice)}</h1>`,
    `<div class="number">${escapeHtml(model.invoiceNumber)}</div>`,
    "</div>",
    "</div>",
    '<div class="details">',
    "<div>",
    `<div class="label muted">${escapeHtml(INVOICE_PDF.billTo)}</div>`,
    `<div class="client">${escapeHtml(model.clientName)}</div>`,
    optionalLine(model.clientEmail),
    optionalLine(model.clientAddress),
    "</div>",
    "<dl>",
    fact(INVOICE_PDF.issueDate, date(model.issueDate)),
    fact(INVOICE_PDF.dueDate, date(model.dueDate)),
    model.paidDate ? fact(INVOICE_PDF.paidDate, date(model.paidDate)) : "",
    showStatus ? fact(INVOICE_PDF.status, escapeHtml(INVOICE_STATUS_LABELS[model.status])) : "",
    model.rate.kind === "single"
      ? fact(INVOICE_PDF.rate, escapeHtml(ratePerHour(model.rate.hourlyRateFormatted)))
      : "",
    fact(paid ? INVOICE_PDF.amountPaid : INVOICE_PDF.amountDue, escapeHtml(model.totalFormatted)),
    "</dl>",
    "</div>",
    "<table>",
    "<thead><tr>",
    `<th>${escapeHtml(INVOICE_PDF.date)}</th>`,
    `<th>${escapeHtml(INVOICE_PDF.description)}</th>`,
    `<th class="num">${escapeHtml(INVOICE_PDF.hours)}</th>`,
    rateColumn ? `<th class="num">${escapeHtml(INVOICE_PDF.rate)}</th>` : "",
    `<th class="num">${escapeHtml(INVOICE_PDF.amount)}</th>`,
    "</tr></thead>",
    `<tbody>${rows}</tbody>`,
    "</table>",
    '<dl class="totals">',
    `<div class="total-row"><dt>${escapeHtml(subtotal)}</dt>` +
      `<dd class="num">${escapeHtml(model.subtotalFormatted)}</dd></div>`,
    vatRow,
    `<div class="total-row grand"><dt>${escapeHtml(paid ? INVOICE_PDF.totalPaid : INVOICE_PDF.totalDue)}</dt>` +
      `<dd class="num">${escapeHtml(model.totalFormatted)}</dd></div>`,
    "</dl>",
    model.notes
      ? `<div class="payment"><div class="label muted">${escapeHtml(INVOICE_PDF.paymentDetails)}</div>` +
        `<div class="muted">${escapeHtml(model.notes)}</div></div>`
      : "",
    "</body>",
    "</html>",
  ]
    .filter((part) => part !== "")
    .join("\n");
}
