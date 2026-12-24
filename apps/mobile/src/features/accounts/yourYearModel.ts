/**
 * What "Your year" shows (feature plan F5), built from the saved rows as web's `YourYearPage`
 * builds it. Every figure is the engine's; this file picks the year and shapes the charts.
 */
import { resolveNetWorthScope, selectChartScale } from "@flump/finance-engine/accounts";
import type { NetWorthLeftOut } from "@flump/finance-engine/accounts";
import type { NetWorthBasis } from "@flump/finance-engine/check-in";
import {
  holdPendingMonth,
  selectDebtsOverTime,
  selectHoldingsOverTime,
  selectSavedNetWorthSeries,
  selectYearHistory,
  selectYearSummaries,
} from "@flump/finance-engine/net-worth";
import type {
  DebtsOverTime,
  HoldingsOverTime,
  YearHistory,
  YearSummary,
} from "@flump/finance-engine/net-worth";
import type { AppAccount, AppAccountMonth, NetWorthHistory } from "./accountsModel";

export interface YourYearView extends YearHistory {
  /** Every year with a recorded month, oldest first. */
  years: Array<YearSummary>;
  chart: NetWorthHistory["chart"];
  chartTicks: NetWorthHistory["chartTicks"];
  holdings: HoldingsOverTime;
  debts: DebtsOverTime;
  leftOut: ReadonlyArray<NetWorthLeftOut>;
  /** The current month, "YYYY-MM". */
  currentMonth: string;
}

/** The year asked for, else the latest recorded one; null with nothing recorded. */
export function buildYourYear(input: {
  accounts: ReadonlyArray<AppAccount>;
  details: ReadonlyArray<AppAccountMonth>;
  basis: NetWorthBasis;
  currentMonth: string;
  /** The newest month with a completed check-in, or null: this month counts only once it is done. */
  latestCompletedMonth: string | null;
  year: number | null;
}): YourYearView | null {
  const { accounts, details, basis, currentMonth } = input;
  const { leftOut } = resolveNetWorthScope(accounts, basis);
  const series = holdPendingMonth(
    selectSavedNetWorthSeries(accounts, details, currentMonth, basis),
    {
      accounts,
      details,
      currentMonth,
      checkedIn: !!input.latestCompletedMonth && input.latestCompletedMonth >= currentMonth,
    },
  );
  const years = selectYearSummaries(series, currentMonth, leftOut);
  const chosen = years.find((y) => y.year === input.year) ?? years.at(-1);
  const history = chosen ? selectYearHistory(series, accounts, years, chosen.year) : null;
  if (!history) {
    return null;
  }
  const { fractions, ticks } = selectChartScale(history.series.map((p) => p.netWorth));
  const options = { endsAtSavedBalances: history.summary.isCurrent };
  return {
    ...history,
    years,
    chart: history.series.map((p, i) => ({
      fraction: fractions[i] ?? 0.5,
      carried: p.allCarried,
    })),
    chartTicks: ticks,
    holdings: selectHoldingsOverTime(history.series, accounts, leftOut, options),
    debts: selectDebtsOverTime(history.series, accounts, leftOut, options),
    leftOut,
    currentMonth,
  };
}
