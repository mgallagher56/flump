import { changeLine, sinceLabel } from "@flump/copy/home";
import { selectNetWorthChange } from "@flump/finance-engine";
import type { RecordedMonthPoint } from "@flump/finance-engine";
import type { KpiDelta } from "@repo/ui";

/** A recorded month's net worth, as the loader passes it to the dashboard. No other figures. */
export interface PriorNetWorth {
  /** "YYYY-MM". */
  month: string;
  netWorth: number;
}

/**
 * The month the hero compares with and its total, as the loader passes it on: the engine's
 * `selectNetWorthChange` picks it (E12 S5), so web and the mobile app compare with the same month.
 * `null` when there is no earlier recorded month or today's figure is unknown.
 */
export function priorNetWorth(
  netWorth: number | null,
  series: ReadonlyArray<RecordedMonthPoint>,
  currentMonth: string,
): PriorNetWorth | null {
  const change = selectNetWorthChange(netWorth, series, currentMonth);
  // The engine keeps the last point for a month given twice, so this does too.
  const prior = change ? series.findLast((p) => p.month === change.priorMonth) : undefined;
  return prior ? { month: prior.month, netWorth: prior.netWorth } : null;
}

export { sinceLabel };

/**
 * The hero's one delta (E16 P6): today's net worth against the latest recorded month before this
 * one, in whole pounds, from the engine's `selectNetWorthChange`. The arrow and its spoken word carry the direction, so the text has no sign
 * ("£320 since October"). `null` when no earlier month is recorded.
 */
export function netWorthDelta(
  netWorth: number | null,
  prior: PriorNetWorth | null | undefined,
  currentMonth: string,
): KpiDelta | null {
  if (!prior) {
    return null;
  }
  // The arithmetic is the engine's (E12 S5), so web and the mobile app show the same change.
  const result = selectNetWorthChange(
    netWorth,
    [{ month: prior.month, netWorth: prior.netWorth, allCarried: false }],
    currentMonth,
  );
  if (!result) {
    return null;
  }
  const { direction, text } = changeLine(result, currentMonth);
  return { direction, text, polarity: "asset" };
}
