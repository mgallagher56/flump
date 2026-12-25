import { addBudgetMonths } from "../budget-dates.js";
import type { InvoicingKpiInvoiceInput } from "../invoicing/index.js";
import { emptyChart, sumOf } from "./types.js";
import type { HomeChartChoice, HomeChartEmpty, HomeChartMonth, HomeChartResult } from "./types.js";

export interface InvoiceMonth {
  month: HomeChartMonth;
  /** Paid in this month. */
  paid: number;
  /** Sent in this month and not paid yet. */
  waiting: number;
}

export interface InvoiceMonthsFigures extends HomeChartResult<"invoiceMonths"> {
  months: Array<InvoiceMonth>;
  /** Everything not paid yet, whenever it was sent, as the work log says. */
  waiting: number;
  /** The part of it sent outside these months. */
  waitingOutside: number;
  paid: number;
}

/** The longest span the chart can cover, so the figures sent hold every choice. */
const MOST_MONTHS = 12;

const totalInMonth = (
  invoices: ReadonlyArray<InvoicingKpiInvoiceInput>,
  dateOf: (invoice: InvoicingKpiInvoiceInput) => string,
  month: HomeChartMonth,
): number =>
  sumOf(invoices.map((invoice) => (dateOf(invoice).startsWith(month) ? invoice.total : 0)));

/** Paid invoices by the month they were paid in, and those still waiting by the month they were sent. */
export function selectInvoiceMonths(
  invoices: ReadonlyArray<InvoicingKpiInvoiceInput>,
  thisMonth: HomeChartMonth,
): InvoiceMonthsFigures | HomeChartEmpty {
  const paid = invoices.filter(({ status }) => status === "paid");
  const waiting = invoices.filter(({ status }) => status === "issued");
  const months = Array.from({ length: MOST_MONTHS }, (_, i): InvoiceMonth => {
    const month = addBudgetMonths(thisMonth, i + 1 - MOST_MONTHS);
    return {
      month,
      paid: totalInMonth(paid, ({ paidDate, issueDate }) => paidDate ?? issueDate, month),
      waiting: totalInMonth(waiting, ({ issueDate }) => issueDate, month),
    };
  });
  return withinMonths(
    {
      kind: "invoiceMonths",
      parts: [],
      months,
      waiting: sumOf(waiting.map(({ total }) => total)),
      waitingOutside: 0,
      paid: 0,
    },
    MOST_MONTHS,
  );
}

function withinMonths(
  figures: InvoiceMonthsFigures,
  span: number,
): InvoiceMonthsFigures | HomeChartEmpty {
  const months = figures.months.slice(-span);
  const paid = sumOf(months.map((month) => month.paid));
  const waiting = sumOf(months.map((month) => month.waiting));
  return paid + waiting > 0
    ? { ...figures, months, paid, waitingOutside: sumOf([figures.waiting, -waiting]) }
    : emptyChart("invoices");
}

/** The months a chart covers, out of the longest span already worked out. */
export const selectInvoiceSpan = (
  { months }: HomeChartChoice,
  figures: InvoiceMonthsFigures | HomeChartEmpty,
): InvoiceMonthsFigures | HomeChartEmpty =>
  figures.kind === "empty" ? figures : withinMonths(figures, months ?? MOST_MONTHS);
