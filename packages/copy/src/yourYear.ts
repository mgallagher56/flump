/**
 * "Your year" (feature plan F5), read by web and the phone, so an edit here changes both. The
 * owner's ruling (22 December 2026): a stats page for looking at your history year by year, with
 * charts, that the person can customise. So: figures and charts only, years in their own order, a
 * change worded the same whichever way it went, and nothing that grades or praises a year.
 *
 * It differs from Net worth history, whose months it charts with the same parts: that page is the
 * latest months and where you check in; this one is one calendar year, and the years side by side.
 */
import type { YourYearPart } from "@flump/api-contract";
import type { YearHistory, YearSummary } from "@flump/finance-engine/net-worth";
import { formatCurrency } from "@flump/format";
import { comparedMonthsText, formatMonth, HISTORY, pounds, sentences } from "./accounts.js";
import { carriedSentences, DEBTS, HOLDINGS } from "./historyOverTime.js";

export const YOUR_YEAR = {
  title: "Your year",
  description: "Your recorded balances, one calendar year at a time.",
  /** The link on Net worth history. */
  link: "See your history year by year",
  back: "Back to net worth history",
  yearLabel: "Year",
  loading: "Loading your year",
  noChange: "One month recorded",
  noChangePrompt: "The change shows once you have two months recorded.",
  chartTitle: "Net worth by month",
  /** December of the year before is drawn too, so it counts. */
  fewMonths: "The charts show once there are three recorded months to draw.",
  showAccounts: "Show each account",
  hideAccounts: "Hide each account",
  notRecorded: "Not recorded",
  /** Phone: after the month whose balance is an earlier one. */
  carried: "carried forward",
  yearsTitle: "Your years side by side",
  yearsDescription: "Your net worth in the last month you recorded each year.",
  yearsChartTitle: "Net worth by year",
  fewYears: "The chart shows once you have three years recorded.",
  /** Web. Read after "Show data", so the button names its chart. */
  yearsDataName: "net worth by year",
  yearsTableCaption: "Net worth and change by year",
  lastMonth: "Last month recorded",
  netWorth: "Net worth",
  change: "Change",
  emptyTitle: HISTORY.emptyTitle,
  empty: "A year shows here once you have recorded a month of balances in it.",
  choose: "Choose what shows here",
  chooseRule: "Choose which parts show. The website and the app show the same ones.",
  done: "Done",
  saveFailed: "We could not save that choice. Try again.",
} as const;

/** The parts a person can hide, as "Choose what shows here" names them. */
export const YOUR_YEAR_PART_COPY: Readonly<
  Record<YourYearPart, { label: string; description: string }>
> = {
  netWorth: { label: YOUR_YEAR.chartTitle, description: "A line through the year" },
  own: { label: HOLDINGS.title, description: "What you own each month, by kind of account" },
  owe: { label: DEBTS.title, description: "What you owe each month, by kind of debt" },
  accounts: { label: "Each account", description: "At the start and end of the year" },
  years: { label: YOUR_YEAR.yearsTitle, description: "Net worth and its change, every year" },
};

/** "2025", or "2026 so far" for the year that is not over. */
export const yearName = (year: Pick<YearSummary, "year" | "isCurrent">): string =>
  year.isCurrent ? `${year.year} so far` : String(year.year);

/** Room for one character of a bar's amount, in px or points at the usual text size. */
const AMOUNT_CHARACTER = 8;
/** The gap kept between two amounts side by side. */
const AMOUNT_GAP = 4;
/** A year is named under its amount, so a slot is never narrower than "2026". */
const YEAR_CHARACTERS = 4;

const amountsFit = (amounts: ReadonlyArray<string>, slot: number): boolean =>
  amounts.every((a) => Math.max(a.length, YEAR_CHARACTERS) * AMOUNT_CHARACTER + AMOUNT_GAP <= slot);

/**
 * The amounts above the year bars, all in one form: whole pounds where the longest fits its bar's
 * slot, shortened ("£312.4k") where only that fits, and null where neither does.
 */
export function yearBarAmounts(
  netWorths: ReadonlyArray<number>,
  slot: number,
): ReadonlyArray<string> | null {
  const whole = netWorths.map((n) => pounds(n));
  const short = netWorths.map((n) => formatCurrency(n, undefined, { compact: true }));
  return amountsFit(whole, slot) ? whole : amountsFit(short, slot) ? short : null;
}

/** Whether these amounts, in whole pounds, fit side by side in slots this wide. */
export const wholeAmountsFit = (netWorths: ReadonlyArray<number>, slot: number): boolean =>
  amountsFit(
    netWorths.map((n) => pounds(n)),
    slot,
  );

/** Under this year's bar, its last recorded month ("to Feb"); nothing under a finished year. */
export const yearBarNote = (year: Pick<YearSummary, "month" | "isCurrent">): string =>
  year.isCurrent ? `to ${formatMonth(year.month).slice(0, 3)}` : "";

/** "Net worth change in 2025". */
export const yearChangeLabel = (year: Pick<YearSummary, "year" | "isCurrent">): string =>
  `Net worth change in ${yearName(year)}`;

/** The hero's line: the two recorded months compared, then what net worth leaves out. */
export const yearComparedLine = (year: YearSummary, basis: string): string =>
  sentences(
    year.comparison ? `${comparedMonthsText(year.comparison)}.` : YOUR_YEAR.noChangePrompt,
    basis,
  );

/** The month chart in words: its months, then how carried ones show. The hero has the change. */
export function yearChartSummary(
  { series }: Pick<YearHistory, "series">,
  currentMonth: string,
): string {
  const first = series[0];
  const last = series.at(-1);
  if (!first || !last) {
    return "";
  }
  return sentences(
    `Your net worth each month, ${formatMonth(first.month)} to ${formatMonth(last.month)}.`,
    ...carriedSentences(
      series.map((p) => ({ month: p.month, carried: p.allCarried })),
      currentMonth,
    ),
  );
}

/** The year bars in words: which years, and that the last is not over. */
export function yearsSummary(years: ReadonlyArray<YearSummary>): string {
  const first = years[0];
  const last = years.at(-1);
  if (!first || !last) {
    return "";
  }
  return sentences(
    `Your net worth in the last month recorded each year, ${first.year} to ${last.year}.`,
    last.isCurrent ? `${last.year} is up to ${formatMonth(last.month)}.` : "",
  );
}
