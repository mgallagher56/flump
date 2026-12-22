import {
  INVOICE_PDF,
  INVOICE_STATUS_LABELS,
  ratePerHour,
  subtotalWithHours,
} from "@flump/copy/invoicing";
import type { InvoicePrintModel, InvoiceStatus } from "@flump/finance-engine/invoicing";
import { formatDate } from "@repo/ui";
import type { FC } from "react";
import {
  businessName,
  cell,
  clientName,
  description,
  details,
  facts,
  factValue,
  header,
  headCell,
  invoiceHeading,
  invoiceNumber,
  label,
  lineDetail,
  muted,
  payment,
  row,
  sheet,
  stack,
  table,
  titleBlock,
  totalAmount,
  totalRow,
  totals,
  totalTerm,
} from "./InvoicePrintSheet.styles";

export interface InvoicePrintSheetProps {
  /** The engine's print model (`buildInvoicePrintModel`). */
  model: InvoicePrintModel;
}

const STATUS_LABELS: Record<InvoiceStatus, string> = INVOICE_STATUS_LABELS;

const displayDate = (iso: string) => formatDate(iso, { placeholder: iso });

/** "Amount paid" once paid; otherwise what the client owes. */
const amountLabel = (status: InvoiceStatus) =>
  status === "paid" ? INVOICE_PDF.amountPaid : INVOICE_PDF.amountDue;

const totalLabel = (status: InvoiceStatus) =>
  status === "paid" ? INVOICE_PDF.totalPaid : INVOICE_PDF.totalDue;

const subtotalLabel = (totalHoursFormatted: string | null) =>
  totalHoursFormatted === null ? INVOICE_PDF.subtotal : subtotalWithHours(totalHoursFormatted);

interface FactProps {
  term: string;
  value: string;
  id?: string;
}

const Fact: FC<FactProps> = ({ term, value, id }) => (
  <div>
    <dt className={label()}>{term}</dt>
    <dd className={factValue()} id={id} data-testid={id}>
      {value}
    </dd>
  </div>
);

/**
 * One invoice as it prints (owner's layout A, "Classic"): business details and the invoice number,
 * the client with the dates and amount due, the line table, the totals and the payment details.
 * Every figure shows pounds and pence, as the engine formats it for web and phone alike
 * (`formatInvoicePrintMoney`). The hourly rate shows once when every line shares it and as a column when they differ
 * (`invoiceRateDisplay`); a line's extra detail shows under its description only when the model
 * carries it. Marked `data-print-root`, so printing the page prints this alone (`index.css`).
 */
export const InvoicePrintSheet: FC<InvoicePrintSheetProps> = ({ model }) => {
  const rateColumn = model.rate.kind === "perLine";
  // Draft and void invoices say so; an issued or paid one needs no status line.
  const showStatus = model.status === "draft" || model.status === "void";
  return (
    <article
      id="invoice-print-sheet"
      data-testid="invoice-print-sheet"
      data-print-root=""
      aria-label={`Invoice ${model.invoiceNumber}`}
      className={sheet()}
    >
      <header className={header()}>
        <div className={stack()}>
          <p className={businessName()}>{model.businessName}</p>
          {model.businessAddress ? <span className={muted()}>{model.businessAddress}</span> : null}
          {model.businessEmail ? <span className={muted()}>{model.businessEmail}</span> : null}
          {model.vatNumber ? (
            <span className={muted()}>
              {INVOICE_PDF.vatNumber} {model.vatNumber}
            </span>
          ) : null}
        </div>
        <div className={titleBlock()}>
          <h2 className={invoiceHeading()}>{INVOICE_PDF.invoice}</h2>
          <span className={invoiceNumber()}>{model.invoiceNumber}</span>
        </div>
      </header>

      <div className={details()}>
        <div className={stack()}>
          <span className={label()}>{INVOICE_PDF.billTo}</span>
          <span className={clientName()}>{model.clientName}</span>
          {model.clientEmail ? <span className={muted()}>{model.clientEmail}</span> : null}
          {model.clientAddress ? <span className={muted()}>{model.clientAddress}</span> : null}
        </div>
        <dl className={facts()}>
          <Fact term={INVOICE_PDF.issueDate} value={displayDate(model.issueDate)} />
          <Fact term={INVOICE_PDF.dueDate} value={displayDate(model.dueDate)} />
          {model.paidDate ? (
            <Fact term={INVOICE_PDF.paidDate} value={displayDate(model.paidDate)} />
          ) : null}
          {showStatus ? (
            <Fact term={INVOICE_PDF.status} value={STATUS_LABELS[model.status]} />
          ) : null}
          {model.rate.kind === "single" ? (
            <Fact
              term={INVOICE_PDF.rate}
              value={ratePerHour(model.rate.hourlyRateFormatted)}
              id="invoice-print-rate"
            />
          ) : null}
          <Fact term={amountLabel(model.status)} value={model.totalFormatted} />
        </dl>
      </div>

      <table className={table()}>
        <thead>
          <tr>
            <th scope="col" className={headCell()}>
              {INVOICE_PDF.date}
            </th>
            <th scope="col" className={headCell()}>
              {INVOICE_PDF.description}
            </th>
            <th scope="col" className={headCell({ numeric: true })}>
              {INVOICE_PDF.hours}
            </th>
            {rateColumn ? (
              <th scope="col" className={headCell({ numeric: true })}>
                {INVOICE_PDF.rate}
              </th>
            ) : null}
            <th scope="col" className={headCell({ numeric: true })}>
              {INVOICE_PDF.amount}
            </th>
          </tr>
        </thead>
        <tbody>
          {model.lines.map((line) => (
            <tr key={line.id} className={row()}>
              <td className={cell({ quiet: true, nowrap: true })}>{displayDate(line.date)}</td>
              <td className={cell()}>
                <div className={description()}>{line.description}</div>
                {line.detail ? (
                  <div
                    className={lineDetail()}
                    id={`invoice-print-detail-${line.id}`}
                    data-testid={`invoice-print-detail-${line.id}`}
                  >
                    {line.detail}
                  </div>
                ) : null}
              </td>
              <td className={cell({ quiet: true, numeric: true })}>{line.hoursFormatted}</td>
              {rateColumn ? (
                <td className={cell({ quiet: true, numeric: true })}>{line.hourlyRateFormatted}</td>
              ) : null}
              <td className={cell({ numeric: true })}>{line.amountFormatted}</td>
            </tr>
          ))}
        </tbody>
      </table>

      <dl className={totals()} id="invoice-print-totals" data-testid="invoice-print-totals">
        <div className={totalRow()}>
          <dt className={totalTerm()}>{subtotalLabel(model.totalHoursFormatted)}</dt>
          <dd className={totalAmount()}>{model.subtotalFormatted}</dd>
        </div>
        {model.vatLabel ? (
          <div className={totalRow()}>
            <dt className={totalTerm()}>{model.vatLabel}</dt>
            <dd className={totalAmount()}>{model.vatAmountFormatted}</dd>
          </div>
        ) : null}
        <div className={totalRow({ grand: true })}>
          <dt className={totalTerm()}>{totalLabel(model.status)}</dt>
          <dd className={totalAmount()}>{model.totalFormatted}</dd>
        </div>
      </dl>

      {model.notes ? (
        <div className={payment()}>
          <span className={label()}>{INVOICE_PDF.paymentDetails}</span>
          <span className={muted()}>{model.notes}</span>
        </div>
      ) : null}
    </article>
  );
};
