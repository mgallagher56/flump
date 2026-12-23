/**
 * The Home hero's figures on their own (`@flump/finance-engine/net-worth`), for the mobile app (E12
 * S5). Metro does not drop unused exports, so importing the package root bundles all of it,
 * including the tax vector catalogue. This entry reaches only what the hero, the settings page and net worth history need;
 * `net-worth-entry.test.ts` keeps the vectors out of it.
 */

export { holdPendingMonth, selectSavedNetWorthSeries } from "./check-in.js";
export { isClosedAccount, splitClosedAccounts, withClosedAccounts } from "./closed-accounts.js";
export {
  FIGURE_WORKING_TITLE,
  type FigureWorking,
  type FigureWorkingPart,
  type FigureWorkingSign,
  type FigureWorkingToken,
  type FormattedFigureWorking,
  figureWorkingButtonLabel,
  formatFigureWorking,
  formatWorkingPounds,
  sumWorkingParts,
} from "./figure-working.js";
export {
  joinNetWorthLeftOut,
  type NetWorthBasis,
  type NetWorthChoicesAvailable,
  type NetWorthLeftOut,
  netWorthBasisFromProfile,
  netWorthChoicesAvailable,
  offersAnyNetWorthChoice,
} from "./net-worth-basis.js";
export { type NetWorthChange, selectNetWorthChange } from "./net-worth-change.js";
export {
  formatTrendTodayLine,
  type NetWorthTrend,
  type NetWorthTrendBar,
  type NetWorthTrendNow,
  type NetWorthTrendOptions,
  type NetWorthTrendScale,
  selectNetWorthTrend,
  TREND_FLOOR,
  TREND_LEVEL_HEIGHT,
  TREND_LEVEL_POUNDS,
  TREND_LEVEL_SHARE,
  TREND_MAX_GAP_DOTS,
} from "./net-worth-trend.js";
export { type NetWorthTotals, selectNetWorth } from "./picture/selectors/portfolio-totals.js";
export { PortfolioSnapshot } from "./portfolio.js";
// Net worth history's spreadsheet and its over-time sections (E30 v2), for the mobile history.
export { formatSnapshotHistoryCsv, snapshotCsvFileName } from "./snapshot-csv.js";
export {
  type DebtsMonth,
  type DebtsOverTime,
  HELD_GROUPS,
  type HeldGroup,
  type HoldingsChartGroups,
  type HoldingsMonth,
  type HoldingsOverTime,
  holdingsRestAmount,
  OWED_GROUPS,
  type OwedGroup,
  selectDebtsChartGroups,
  selectDebtsOverTime,
  selectHoldingsChartGroups,
  selectHoldingsOverTime,
} from "./snapshot-holdings.js";
export {
  forecastAddedLaterSentence,
  forecastFlatSentence,
  type SnapshotForecast,
  type SnapshotForecastInput,
  type SnapshotForecastMonth,
  selectSnapshotForecast,
} from "./snapshot-forecast.js";
// "Your year" on the phone.
export {
  selectYearHistory,
  selectYearSummaries,
  selectZeroBars,
  type YearAccountChange,
  type YearHistory,
  type YearSummary,
  type ZeroBar,
} from "./year-history.js";
export { selectPanelFractions } from "./chart-panels.js";
