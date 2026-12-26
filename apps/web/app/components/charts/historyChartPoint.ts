import type { MonthKey } from "~/utils/londonMonth";

/**
 * Chart points: `netWorth` is the plotted value (an account's balance on the account page), and
 * `recorded` is the same value in a month with a check-in, or null in a carried one, so the line can
 * mark which months were checked in.
 */
export interface HistoryChartPoint {
  month: MonthKey;
  label: string;
  netWorth: number;
  recorded: number | null;
}
