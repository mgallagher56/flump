/**
 * Amounts by month and by tax year for a page's history bars, oldest first. Every bar starts at
 * zero (UX C6), and a run keeps its empty months and years, so the gaps between bars are true.
 *
 * Self-contained (no imports), so the phone can load it on its own.
 */

export interface HistoryBar {
  /** "2026-12" for a month, "2026/27" for a tax year. */
  id: string;
  /** Null when there is no figure to draw, which is not the same as zero. */
  value: number | null;
  /** The month or year that is not over. */
  isCurrent: boolean;
}

export interface DatedAmount {
  /** YYYY-MM-DD. */
  date: string;
  /** With at most two decimal places. */
  amount: number;
}

/** A chart needs three points (UX E7). */
const MIN_BARS = 3;
/** One amount on its own has no history to draw. */
const MIN_WITH_AMOUNTS = 2;
const MAX_MONTHS = 12;

/** Bars all alike show no change, so they are not worth drawing (UX E7). */
const unlessFlat = (bars: Array<HistoryBar>): Array<HistoryBar> => {
  const known = bars.flatMap((b) => (b.value === null ? [] : [b.value]));
  return new Set(known).size > 1 ? bars : [];
};

const monthIndex = (date: string): number =>
  Number(date.slice(0, 4)) * 12 + Number(date.slice(5, 7)) - 1;

const monthKey = (index: number): string =>
  `${Math.floor(index / 12)}-${String((index % 12) + 1).padStart(2, "0")}`;

/**
 * Each month's total, from the first month with an amount to this one: at least three months and at
 * most twelve. Empty while fewer than two of them hold an amount, or when all are the same. An
 * amount dated after this month is left out.
 */
export function selectMonthBars(
  amounts: ReadonlyArray<DatedAmount>,
  today: string,
): Array<HistoryBar> {
  const current = monthIndex(today);
  const pennies = new Map<number, number>();
  for (const { date, amount } of amounts) {
    const index = monthIndex(date);
    if (amount > 0 && index <= current && index > current - MAX_MONTHS) {
      pennies.set(index, (pennies.get(index) ?? 0) + Math.round(amount * 100));
    }
  }
  if (pennies.size < MIN_WITH_AMOUNTS) {
    return [];
  }
  const first = Math.min(current - MIN_BARS + 1, ...pennies.keys());
  return unlessFlat(
    Array.from({ length: current - first + 1 }, (_, i) => ({
      id: monthKey(first + i),
      value: (pennies.get(first + i) ?? 0) / 100,
      isCurrent: first + i === current,
    })),
  );
}

const taxYearName = (start: number): string =>
  `${start}/${String((start + 1) % 100).padStart(2, "0")}`;

/**
 * Each tax year's amount, from the first year that has one to the last. Empty until three years have
 * one, or when all are the same. A year between them with none stays in the run with no figure.
 */
export function selectTaxYearBars(
  amounts: Readonly<Record<string, number>>,
  currentTaxYear: string,
): Array<HistoryBar> {
  const starts = Object.keys(amounts).map((year) => Number(year.slice(0, 4)));
  if (starts.length < MIN_BARS) {
    return [];
  }
  const first = Math.min(...starts);
  return unlessFlat(
    Array.from({ length: Math.max(...starts) - first + 1 }, (_, i) => {
      const id = taxYearName(first + i);
      return { id, value: amounts[id] ?? null, isCurrent: id === currentTaxYear };
    }),
  );
}

/** What an invoice holds that says whether, when and how much was paid. */
export interface PaidInvoiceInput {
  status: string;
  issueDate: string;
  /** Null on an invoice marked as paid before paid dates were kept. */
  paidDate?: string | null;
  total: number;
}

/** What was paid on invoices each month, dated as the "Paid in" figure dates them. */
export const selectPaidInvoiceBars = (
  invoices: ReadonlyArray<PaidInvoiceInput>,
  today: string,
): Array<HistoryBar> =>
  selectMonthBars(
    invoices.flatMap((i) =>
      i.status === "paid" ? [{ date: i.paidDate ?? i.issueDate, amount: i.total }] : [],
    ),
    today,
  );
