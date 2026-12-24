/**
 * The words and written amounts of the bars that show a page's own history: invoices and business
 * payments by month, income by tax year. Read by web and the phone. They describe the records and
 * never judge a month or a year.
 */
import type { HistoryBar } from "@flump/finance-engine/bar-history";
import { formatCurrency } from "@flump/format";
import { formatMonth, sentences } from "./accounts.js";

/** Room for one character of a bar's amount, in px or points at the usual text size. */
const AMOUNT_CHARACTER = 8;
/** The gap kept between two amounts side by side. */
const AMOUNT_GAP = 4;
/** A bar is named under its amount, so a slot is never narrower than "2026". */
const NAME_CHARACTERS = 4;

const fits = (amounts: ReadonlyArray<string>, slot: number, name: number): boolean =>
  amounts.every((a) => Math.max(a.length, name) * AMOUNT_CHARACTER + AMOUNT_GAP <= slot);

/** How a chart writes the amounts on its bars. An amount that is not known is left blank. */
export interface BarAmounts {
  whole: (value: number | null) => string;
  /** With its pence where the bars hold any, for a sentence or a table. */
  exact: (value: number) => string;
  /**
   * The amounts above the bars, all in one form: whole where the longest fits its bar's slot,
   * shortened ("£312.4k") where only that fits, and null where neither does.
   */
  fitted: (values: ReadonlyArray<number | null>, slot: number) => ReadonlyArray<string> | null;
  /** Whether these amounts, written whole, fit side by side in slots this wide. */
  wholeFits: (values: ReadonlyArray<number | null>, slot: number) => boolean;
}

export interface BarAmountsOptions {
  /** The person's own when left out. */
  currency?: string;
  /** The length of the longest bar's name. */
  name?: number;
  fractionDigits?: 0 | 2;
}

/** Amounts in one currency. */
export function barAmounts({
  currency,
  name = NAME_CHARACTERS,
  fractionDigits = 0,
}: BarAmountsOptions = {}): BarAmounts {
  const write = (value: number | null, compact: boolean): string =>
    value === null ? "" : formatCurrency(value, currency, { compact });
  const whole = (value: number | null): string => write(value, false);
  return {
    whole,
    exact: (value) => formatCurrency(value, currency, { fractionDigits }),
    fitted: (values, slot) => {
      const inFull = values.map(whole);
      const short = values.map((v) => write(v, true));
      return fits(inFull, slot, name) ? inFull : fits(short, slot, name) ? short : null;
    },
    wholeFits: (values, slot) => fits(values.map(whole), slot, name),
  };
}

export const PAID_EACH_MONTH = {
  title: "Paid each month",
  month: "Month",
  amount: "Paid",
  dataName: "paid each month",
  invoicesNote:
    "Paid invoices including any VAT. One with no paid date counts in the month it was issued.",
  businessNote: "The business's part of each payment.",
  soFar: "so far",
} as const;

export const INCOME_BY_YEAR = {
  title: "Income by tax year",
  year: "Tax year",
  amount: "Income",
  dataName: "income by tax year",
  notOver: "not over",
  noFigure: "no figure",
  noFigureInTable: "No figure",
} as const;

/** "Dec" under a bar. */
export const monthBarLabel = (bar: Pick<HistoryBar, "id">): string =>
  formatMonth(bar.id).slice(0, 3);

/** "December 2026", or "December 2026 so far" for the month that is not over. */
export const monthBarName = (bar: Pick<HistoryBar, "id" | "isCurrent">): string =>
  bar.isCurrent ? `${formatMonth(bar.id)} ${PAID_EACH_MONTH.soFar}` : formatMonth(bar.id);

/** The months drawn, their total, and the largest one when there is only one. */
export function monthBarsSummary(
  bars: ReadonlyArray<HistoryBar>,
  money: (amount: number) => string,
): string {
  const first = bars[0];
  const last = bars.at(-1);
  if (!first || !last) {
    return "";
  }
  const values = bars.map((b) => b.value ?? 0);
  const most = Math.max(...values);
  const months = bars.filter((b) => b.value === most);
  const total = values.reduce((sum, v) => sum + Math.round(v * 100), 0) / 100;
  return sentences(
    `${money(total)} paid from ${formatMonth(first.id)} to ${formatMonth(last.id)}.`,
    months.length === 1 && months[0]
      ? `The largest month was ${formatMonth(months[0].id)}, at ${money(most)}.`
      : "",
  );
}

/** Under a tax year's bar: the year not over, or a year with no figure. */
export const taxYearBarNote = (bar: Pick<HistoryBar, "value" | "isCurrent">): string =>
  bar.value === null ? INCOME_BY_YEAR.noFigure : bar.isCurrent ? INCOME_BY_YEAR.notOver : "";

/** "2026/27", or "2026/27, not over". */
export const taxYearBarName = (bar: Pick<HistoryBar, "id" | "isCurrent">): string =>
  bar.isCurrent ? `${bar.id}, ${INCOME_BY_YEAR.notOver}` : bar.id;

/** The years drawn, and why the last of them can still change. */
export function taxYearBarsSummary(bars: ReadonlyArray<HistoryBar>): string {
  const first = bars[0];
  const last = bars.at(-1);
  if (!first || !last) {
    return "";
  }
  return sentences(
    `Your income outside PAYE before expenses, ${first.id} to ${last.id}.`,
    bars.some((b) => b.value === null) ? "A year with no estimate has no bar." : "",
    last.isCurrent ? `${last.id} is not over, so its figure can change.` : "",
  );
}
