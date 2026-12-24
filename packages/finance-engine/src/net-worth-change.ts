import type { FigureWorking } from "./figure-working.js";
import type { NetWorthLeftOut } from "./net-worth-basis.js";
import { compareRecordedMonths, SKIPPED_MONTHS_NOTE } from "./recorded-month-comparison.js";
import type { RecordedMonthPoint } from "./recorded-month-comparison.js";

/**
 * The one change beside net worth, on Home (E16 P6) and Net worth history: the figure shown against
 * the latest recorded month before the current one, in whole pounds. Web and the mobile app both
 * read it from here, so neither works out the change itself (E12 S5) and the two pages agree.
 *
 * Unlike `selectRecordedMonthComparison`, which compares two recorded months, this compares the live figure with the last month recorded before this one.
 */
export interface NetWorthChange {
  /** "YYYY-MM": the latest recorded month before the current month. */
  priorMonth: string;
  /** Today's net worth in whole pounds minus that month's, in whole pounds. 0 means the same. */
  change: number;
}

const MONTH_RE = /^\d{4}-(0[1-9]|1[0-2])$/;

/**
 * - Only recorded months (`allCarried === false`) before `currentMonth` count; the input need not be
 *   sorted, and the latest such month is the comparison.
 * - Each side is rounded to whole pounds first, so the figure matches the two rounded figures a
 *   person reads.
 * - Null when today's net worth is unknown or not finite, when no earlier month is recorded, or
 *   when that month's figure is not finite.
 */
export function selectNetWorthChange(
  netWorth: number | null,
  series: ReadonlyArray<RecordedMonthPoint>,
  currentMonth: string,
): NetWorthChange | null {
  if (netWorth === null || !Number.isFinite(netWorth)) {
    return null;
  }
  const prior = series
    .filter((p) => !p.allCarried && MONTH_RE.test(p.month) && p.month < currentMonth)
    .reduce<RecordedMonthPoint | null>(
      (latest, p) => (!latest || p.month >= latest.month ? p : latest),
      null,
    );
  if (!prior || !Number.isFinite(prior.netWorth)) {
    return null;
  }
  return {
    priorMonth: prior.month,
    change: Math.round(netWorth) - Math.round(prior.netWorth) || 0,
  };
}

export interface NetWorthHistoryChange extends NetWorthChange {
  working: FigureWorking;
}

/**
 * Net worth history's change, with its working: the last point of the page's own series, which is
 * the figure shown, less the latest month recorded before the current one. The working subtracts the
 * two whole-pound figures, so it always adds up to the change. Null as `selectNetWorthChange` is.
 *
 * @throws RangeError when a month is not "YYYY-MM".
 */
export function selectNetWorthHistoryChange(
  series: ReadonlyArray<RecordedMonthPoint>,
  currentMonth: string,
  leftOut: ReadonlyArray<NetWorthLeftOut> = [],
): NetWorthHistoryChange | null {
  const shown = series.at(-1);
  const change = shown ? selectNetWorthChange(shown.netWorth, series, currentMonth) : null;
  if (!shown || !change) {
    return null;
  }
  const { working } = compareRecordedMonths(
    { month: change.priorMonth, netWorth: Math.round(shown.netWorth) - change.change },
    { month: shown.month, netWorth: Math.round(shown.netWorth) },
    leftOut,
    SKIPPED_MONTHS_NOTE,
    shown.allCarried ? "today, from your saved balances" : undefined,
  );
  return { ...change, working };
}
