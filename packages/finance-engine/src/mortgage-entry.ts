/**
 * The Mortgage page on its own (`@flump/finance-engine/mortgage`), for the mobile app (E12 S11).
 * Metro does not drop unused exports, so importing the package root bundles all of it, including
 * the tax vector catalogue. This entry reaches the mortgage maths and the fix-end facts but not
 * the vector sign-off (`tax-year-verification.ts`) or the debt payoff schedule;
 * `mortgage-entry.test.ts` keeps them out. `selectMortgagePageFromRows` takes the API rows and
 * does every sum.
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
  estimateHomeEquity,
  type HomeEquity,
  type HomeEquityParts,
  homeEquityParts,
  type HomeProperty,
} from "./home-equity.js";
export {
  type CompareMortgageRatesResult,
  calculateMortgageCostSummary,
  calculateMortgagePayment,
  compareMortgageRates,
  estimateMortgageAtFixEnd,
  type MortgageCostSummary,
  simulateMortgageOverpayment,
} from "./mortgage.js";
export {
  btlAccountTerm,
  firstResidentialFigures,
  fixedRateEndSentence,
  formatDuration,
  formatIsoMonthYear,
  formatRate,
  formatYearsLeft,
  isJointAccount,
  type LoanToValueGap,
  ltvFractionDigits,
  type MortgageCategory,
  type MortgageLastUpdated,
  type MortgagePage,
  type MortgagePageInput,
  type MortgagePageRow,
  type MortgagePartialFigure,
  type MortgageScenarioValues,
  monthlyMortgagePayment,
  mortgageAccountFigures,
  mortgageLastUpdated,
  type Overpayment,
  type OverpaymentRow,
  propertyForMortgage,
  type RateChange,
  type RefinanceWarning,
  type RepaymentType,
  rateChangeTermMonths,
  rateFractionDigits,
  roundRateChange,
  savedMortgageFigures,
  scenarioMonthlyPayment,
  selectMortgagePage,
  selectOverpayment,
  selectRateChange,
  storedMonthlyPayment,
  withWholeBalances,
} from "./mortgage-page.js";
export {
  type MortgageChoice,
  type MortgagePageFromRows,
  type MortgagePageRows,
  selectMortgagePageFromRows,
} from "./mortgage-page-rows.js";
export {
  type AccountFixedRateEnd,
  type FixedRateEndFact,
  fixedRateEnd,
  selectFixedRateEnds,
} from "./picture/selectors/housing-cost.js";
// "Your recorded balances" (E30 v2 V3), for the phone's Mortgage page.
export {
  type MortgageHistory,
  type MortgageHistoryAccount,
  type MortgageHistorySource,
  type MortgageScheduleMissing,
  mortgageHistoryMonthName,
  selectMortgageHistory,
} from "./mortgage-history.js";
export { roundEstimate } from "./round-estimate.js";
