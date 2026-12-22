/**
 * The Savings page on its own (`@flump/finance-engine/savings`), for the mobile app (E12 S12).
 * Metro does not drop unused exports, so importing the package root bundles all of it, including
 * the tax vector catalogue. This entry reaches the Savings page's sums, the ISA allowance and the
 * tax year calendar, but no take-home file, the vector catalogue, its sign-off or the retirement
 * engine; `savings-entry.test.ts` keeps them out. `selectSavingsPageFromRows` takes the API rows
 * and does every sum, each figure with its working.
 */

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
  estimateRecordedReturn,
  MAX_PLAUSIBLE_MONTHLY_RETURN,
  MIN_RECORDED_RETURN_MONTHS,
  type RecordedBalance,
  type RecordedReturnResult,
} from "./recorded-return.js";
export { formatEstimate, roundEstimate } from "./round-estimate.js";
export type { SavingsInterestEstimate } from "./savings-interest.js";
export {
  DEFAULT_FORECAST_YEARS,
  type CalendarMonth,
  type DepositOutcome,
  type DepositTimelineValues,
  defaultDepositTarget,
  depositOutcome,
  depositReachedBy,
  effectiveRateOf,
  formatSavingsDuration,
  formatSavingsRate,
  formatSavingsYears,
  GOAL_SEARCH_MONTHS,
  type GoalResult,
  interestShownParts,
  interestSubtext,
  isRealFigure,
  isSavingsAccountType,
  monthsToGoal,
  projectSavings,
  type RecordedReturnAccount,
  type RecordedReturnDetail,
  type RecordedReturnRow,
  recordedReturnBalances,
  type SavingsForecast,
  type SavingsForecastValues,
  type SavingsPage,
  type SavingsPageFigures,
  type SavingsPageInput,
  type SavingsPageRows,
  type SavingsProjection,
  type SavingsProjectionInput,
  type SavingsProjectionPoint,
  type SavingsStripCard,
  type SavingsStripInput,
  savingsPageAccounts,
  savingsRowBalance,
  savingsZoneSummary,
  selectRecordedReturns,
  selectSavingsForecast,
  selectSavingsPage,
  selectSavingsPageFromRows,
  selectSavingsStrip,
  TODAYS_MONEY_INFLATION,
  withFullStop,
} from "./savings-page.js";
export {
  addGoalMonths,
  canAccountTakeNewGoal,
  formatGoalMonth,
  goalDateMonth,
  goalDateText,
  type GoalMonth,
  goalMonthOf,
  type GoalPounds,
  goalProgressText,
  goalSpentAtReachText,
  goalSpentTodayText,
  goalsSpentTodayText,
  goalTimeText,
  goalTitle,
  type SavingsGoalRecord,
  type SavingsGoals,
  type SavingsGoalsInput,
  type SavingsGoalTime,
  type SavingsGoalView,
  selectSavingsGoals,
} from "./savings-goals.js";
export {
  type IncomeAllowanceKnown,
  type IncomeAllowanceUnknown,
  type IncomeAllowanceUse,
  type IsaAllowanceUse,
  selectTaxAllowances,
  type TaxAllowances,
  type TaxAllowancesInput,
} from "./tax-allowances.js";
export { getUkTaxYearContext, type UkTaxYearContext } from "./uk-tax-year-calendar.js";
