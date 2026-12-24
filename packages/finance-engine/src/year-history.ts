import { selectAccountChangeEffect } from "./account-balance.js";
import { closedMonthOf } from "./closed-accounts.js";
import type { NetWorthLeftOut } from "./net-worth-basis.js";
import { compareRecordedMonths } from "./recorded-month-comparison.js";
import type { RecordedMonthComparison } from "./recorded-month-comparison.js";
import type { NetWorthPoint } from "./snapshots.js";

/**
 * "Your year" (feature plan F5): a person's recorded balances one calendar year at a time, and
 * their years side by side. Pure selectors over the same series as net worth history
 * (`selectSavedNetWorthSeries`), so joint shares, the net worth basis and carry-forward are already
 * applied and the two pages can never disagree.
 *
 * As on net worth history (owner ruling 4), a change is only ever between two **recorded** months:
 * a year runs from the last month recorded before it to the last month recorded in it. The first
 * year runs from its first recorded month.
 */

export interface YearSummary {
  year: number;
  /** The last recorded month in the year, "YYYY-MM". */
  month: string;
  /** Net worth in that month. */
  netWorth: number;
  /** The change over the year; null for a first year with one recorded month. */
  comparison: RecordedMonthComparison | null;
  /** The year of the current month, which is not over. */
  isCurrent: boolean;
}

export interface YearAccountChange {
  accountId: string;
  name: string;
  isLiability: boolean;
  /** The balance at the start of the comparison; null for an account not recorded by then. */
  previous: number | null;
  current: number;
  /** The change's effect on net worth (`selectAccountChangeEffect`); a new account's whole value. */
  effect: number;
  /** No balance was recorded for this account in the year's last recorded month. */
  carried: boolean;
  /** `carried`, from a later month: money already held, first recorded after this year's end. */
  addedLater?: true;
}

/** What the year reads of an account, the closed ones included: their past months still count. */
export interface YearAccountInput {
  id?: string | number | null;
  name?: string | null;
  /** The day it was closed, "YYYY-MM-DD"; null or absent while it is open. */
  closedOn?: string | null;
}

export interface YearHistory {
  summary: YearSummary;
  /**
   * The months to chart: December before, when the history reaches back that far, so a chart starts
   * where the year's change does, then the year's own months.
   */
  series: Array<NetWorthPoint>;
  /** Months in `series` with a recorded balance: a chart needs a few. */
  recordedMonths: number;
  /** What you own first, then what you owe, each by name; empty with no comparison. */
  accounts: Array<YearAccountChange>;
}

const yearOf = (month: string): number => Number(month.slice(0, 4));

/** Every year with a recorded month, oldest first. A year with none is left out. */
export function selectYearSummaries(
  series: ReadonlyArray<NetWorthPoint>,
  currentMonth: string,
  leftOut: ReadonlyArray<NetWorthLeftOut> = [],
): Array<YearSummary> {
  const summaries: Array<YearSummary> = [];
  let start: NetWorthPoint | null = null;
  let end: NetWorthPoint | null = null;
  const close = () => {
    if (!start || !end) {
      return;
    }
    summaries.push({
      year: yearOf(end.month),
      month: end.month,
      netWorth: end.netWorth,
      comparison: start === end ? null : compareRecordedMonths(start, end, leftOut),
      isCurrent: yearOf(end.month) === yearOf(currentMonth),
    });
  };
  for (const point of series) {
    if (point.allCarried) {
      continue;
    }
    if (!end) {
      start = point;
    } else if (yearOf(point.month) !== yearOf(end.month)) {
      close();
      start = end;
    }
    end = point;
  }
  close();
  return summaries;
}

/** One year's months and accounts, or null for a year with no recorded month. */
export function selectYearHistory(
  series: ReadonlyArray<NetWorthPoint>,
  accounts: ReadonlyArray<YearAccountInput>,
  summaries: ReadonlyArray<YearSummary>,
  year: number,
): YearHistory | null {
  const summary = summaries.find((s) => s.year === year);
  if (!summary) {
    return null;
  }
  const own = series.filter((p) => yearOf(p.month) === year);
  const before = series.filter((p) => p.month === `${year - 1}-12`);
  const at = (month: string | undefined) => series.find((p) => p.month === month);
  const from = at(summary.comparison?.previousMonth.key);
  const to = at(summary.month);
  const charted = [...before, ...own];
  return {
    summary,
    series: charted,
    recordedMonths: charted.filter((p) => !p.allCarried).length,
    accounts: from && to ? accountChanges(from, to, accounts) : [],
  };
}

function accountChanges(
  from: NetWorthPoint,
  to: NetWorthPoint,
  accounts: ReadonlyArray<YearAccountInput>,
): Array<YearAccountChange> {
  const names = new Map(accounts.map((a) => [String(a.id).toLowerCase(), a.name]));
  const before = new Map(from.accounts.map((a) => [a.accountId, a.value]));
  const closed = new Map(
    accounts.map((a) => [String(a.id).toLowerCase(), closedMonthOf({ closedOn: a.closedOn })]),
  );
  const closedBy = (id: string, month: string): boolean => {
    const at = closed.get(id.toLowerCase());
    return !!at && at <= month;
  };
  return (
    to.accounts
      // Closed before the comparison starts: £0 at both ends, so it is not part of this year.
      .filter((a) => !closedBy(a.accountId, from.month))
      .map((a) => {
        const previous = before.get(a.accountId) ?? null;
        const change = Math.round((a.value - (previous ?? 0)) * 100) / 100;
        return {
          accountId: a.accountId,
          name: names.get(a.accountId.toLowerCase()) || "Account",
          isLiability: a.isLiability,
          previous,
          current: a.value,
          effect: selectAccountChangeEffect(change, a.isLiability),
          // Closed is £0 for certain, not an older balance carried on.
          carried: a.carried && !closedBy(a.accountId, to.month),
          ...(a.beforeFirstRecord && { addedLater: true as const }),
        };
      })
      .sort(
        (x, y) =>
          Number(x.isLiability) - Number(y.isLiability) ||
          x.name.localeCompare(y.name, "en-GB") ||
          x.accountId.localeCompare(y.accountId),
      )
  );
}

/** A bar from zero, as fractions of the plot: 0 is the bottom edge, 1 the top. */
export interface ZeroBar {
  bottom: number;
  top: number;
}

/**
 * Bars that all start at zero on one linear scale (UX C6), for the phone's year bars: one below
 * zero hangs from the zero line. `zero` is that line's height.
 */
export function selectZeroBars(values: ReadonlyArray<number>): {
  zero: number;
  bars: Array<ZeroBar>;
} {
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  const span = high - low || 1;
  const place = (v: number): number => Math.round(((v - low) / span) * 10_000) / 10_000;
  return {
    zero: place(0),
    bars: values.map((v) => ({ bottom: place(Math.min(v, 0)), top: place(Math.max(v, 0)) })),
  };
}
