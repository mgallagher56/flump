/**
 * The Mortgage estimates page on its own (`@flump/finance-engine/mortgage-estimates`), for the
 * mobile app (E12 S22) and web's page. Metro does not drop unused exports, so importing the package
 * root bundles all of it, including the tax vector catalogue. This entry reaches the loan
 * estimates, the property price solver, the property transaction tax, the dated rate bands, the
 * mortgage maths and the budget figures and housing room selectors, but no vector catalogue,
 * sign-off check, take-home what-if, health score or picture builder;
 * `mortgage-estimates-entry.test.ts` keeps them out. The package root does not re-export
 * `mortgage-estimates-page.ts`, so it stays out of web's shared first-load chunk.
 */

export { MORTGAGE_ESTIMATE_STANDALONE_NOTICE } from "./disclaimers.js";
export {
  type BudgetLoanEstimateInput,
  type BudgetLoanEstimateResult,
  calculateBudgetLoanEstimate,
  calculateIncomeMultipleRange,
  DEFAULT_ESTIMATE_TERM_MONTHS,
  DEFAULT_INCOME_MULTIPLE_HIGH,
  DEFAULT_INCOME_MULTIPLE_LOW,
  type IncomeMultipleRangeInput,
  type IncomeMultipleRangeResult,
  resolveEstimateTermMonths,
} from "./mortgage-affordability.js";
export {
  asksFirstTimeBuyerQuestion,
  type CurrentHousingFact,
  type CurrentHousingLabel,
  currentHousingFact,
  DEFAULT_RATE_CHANGE_DELTA_PCT,
  depositDrawerStartsOpen,
  type EstimateDepositRow,
  type EstimateSpan,
  estimateSpanText,
  estimateStampDuty,
  estimateTermMonths,
  estimatesBudgetLoanInput,
  estimatesDefaultMonthlyPayment,
  estimatesIncomeInput,
  estimatesRateChangeLoan,
  estimatesRateChangeRate,
  estimatesResidentialMortgage,
  estimatesSavedSalary,
  estimatesShowsStampDuty,
  estimatesStampDutyFromTool,
  type FieldLimits,
  formatLongDate,
  formatLongMonthYear,
  formatTax,
  type HousingRoomShown,
  type HousingRoomSwitches,
  housingRoomShown,
  INCOME_MULTIPLE_LIMITS,
  type IncomeMultipleView,
  incomeMultipleFallback,
  incomeMultipleView,
  LOAN_FROM_PAYMENT_LIMITS,
  type LoanFromPaymentPrompt,
  type LoanFromPaymentView,
  type LoanRateHelper,
  loanFromPaymentView,
  type MortgageEstimatesAccount,
  type MortgageEstimatesFigures,
  type MortgageEstimatesRows,
  type MortgageEstimatesSaved,
  type MortgageEstimatesScenario,
  type MortgageEstimateTool,
  mortgageEstimatesHousingRoom,
  mortgageEstimatesSavedScenario,
  RATE_CHANGE_LIMITS,
  type RateChangeNote,
  type RateChangeView,
  rateChangeDeltaUnit,
  rateChangeFixEnd,
  rateChangeView,
  rateTableMonthLabel,
  readIncomeMultiple,
  selectMortgageEstimatesFromRows,
  selectMortgageEstimatesSaved,
  solutionTax,
  type StampDutyFromEstimate,
  type StampDutyInputs,
  type StampDutyPrompt,
  type StampDutyView,
  stampDutyFromEstimateFigures,
  stampDutyTaxAnswers,
  stampDutyView,
  taxLabel,
  toNumber,
} from "./mortgage-estimates-page.js";
export {
  isMortgageRateTableStale,
  MORTGAGE_RATE_TABLE_AS_OF,
  type MortgageRateBand,
} from "./mortgage-rate-assumptions.js";
export { type Figure, figureKnown, figureUnknown, isFigureKnown } from "./picture/figure.js";
export type { HousingRoom } from "./picture/selectors/housing-room.js";
export {
  type PropertyPriceSolution,
  type PropertyPriceTaxAnswers,
  solvePropertyPrice,
} from "./property-price-solver.js";
export { formatEstimate, roundEstimate } from "./round-estimate.js";
export {
  calculatePropertyTransactionTax,
  PROPERTY_TAX_REGIME_META,
  type PropertyTransactionTaxResult,
  type UkPropertyTaxJurisdiction,
} from "./uk-property-transaction-tax.js";
