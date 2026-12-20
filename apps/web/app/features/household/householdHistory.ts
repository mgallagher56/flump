import type { HouseholdViewNetWorthMonth } from "@flump/api-contract";
import { formatMonthTick } from "@repo/ui";
import type { HistoryChartPoint } from "~/features/snapshot/snapshotModel";

export interface HouseholdHistorySeries {
  points: Array<HistoryChartPoint>;
  recordedMonths: number;
}

/**
 * Chart points for the household monthly net worth (E34 C4). The figures come from
 * `GET /household/view`, worked out by the engine as the household net worth on Dashboard and
 * Accounts is (selectHouseholdNetWorthSeries); nothing is added up here.
 */
export function buildHouseholdHistory(
  months: ReadonlyArray<HouseholdViewNetWorthMonth>,
): HouseholdHistorySeries {
  const points = months.map((m): HistoryChartPoint => ({
    month: m.month,
    label: formatMonthTick(m.month, "2-digit"),
    netWorth: m.netWorth,
    recorded: m.allCarried ? null : m.netWorth,
    carried: m.allCarried ? m.netWorth : null,
  }));
  return {
    points,
    recordedMonths: points.filter((p) => p.recorded !== null).length,
  };
}
