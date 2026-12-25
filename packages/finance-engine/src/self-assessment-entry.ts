/**
 * The Self Assessment pages on their own (`@flump/finance-engine/self-assessment`), for the mobile
 * app (E12 S13). Metro does not drop unused exports, so importing the package root bundles all of
 * it, including the tax vector catalogue. This entry reaches the core tax calculator but not the
 * vector sign-off (`tax-year-verification.ts`), the take-home and what-if modules or the debt
 * payoff schedule; `self-assessment-entry.test.ts` keeps them out. `selectSelfAssessmentPage` and
 * `selectSelfAssessmentSource` take the API rows and do every sum. The buy to let yields
 * (`selectBtlPropertyYields`, E12 S22) are here too: the Mortgage screen reads rent from tax records.
 */

export {
  type BtlPropertyYield,
  btlPropertyYields,
  rentForPropertyInYear,
  selectBtlPropertyYields,
} from "./btl-yield.js";
export {
  bulkTaxRecordRequests,
  copiedAmountAt,
  copyTaxYearCandidates,
  copyTaxYearOptions,
  type CopyTaxYearRequest,
  copyTaxYearRequest,
  type CopyTaxYearRow,
  copyTaxYearRows,
} from "./copy-tax-year.js";
export {
  type CalculatedInterestOffer,
  calculatedInterestOffers,
  linkableAccountsFor,
  linkFits,
  type RateDatesOnly,
  rateDatesOnlyMortgages,
  type RateDatesTarget,
  rateDatesTargetFor,
  type TaxAccount,
} from "./linked-tax-accounts.js";
export {
  type MortgageRatePeriod,
  type RatePeriodDraft,
  type RatePeriodDraftProblem,
  ratePeriodsFromDrafts,
} from "./mortgage-rate-periods.js";
export {
  MTD_INCOME_TAX_GOV_UK_LINKS,
  type MtdIncomeTaxPosition,
  mtdIncomeTaxPosition,
} from "./mtd-income-tax.js";
export {
  type AllowancesUsed,
  allowancesUsed,
  availableTaxYears,
  type PensionPaymentsNote,
  type PensionPaymentsSummary,
  pensionPaymentWithTopUp,
  personalAllowanceTaperNote,
  recordGroup,
  type RentalShareLine,
  type RentalShareNotice,
  rentalShareLines,
  rentalShareNotice,
  resolveSelectedTaxYear,
  SELF_ASSESSMENT_SOURCE_ORDER,
  type SelfAssessmentAccount,
  type SelfAssessmentEstimates,
  type SelfAssessmentFacts,
  type SelfAssessmentHeadline,
  type SelfAssessmentPage,
  type SelfAssessmentPageInput,
  type SelfAssessmentSource,
  type SelfAssessmentSourceComparison,
  type SelfAssessmentSourceInput,
  type SelfAssessmentSourceRow,
  type SelfAssessmentSourceSummary,
  type SelfAssessmentWorkingKey,
  type SelfAssessmentWorkingRow,
  type SelfAssessmentWorkings,
  selectSelfAssessmentPage,
  selectSelfAssessmentSource,
  selfAssessmentBillDueDate,
  selfAssessmentEstimates,
  selfAssessmentHeadline,
  type SelfAssessmentPaymentPlanKind,
  type SelfAssessmentPaymentPlans,
  selfAssessmentPaymentPlans,
  selfAssessmentSourceRows,
  selfAssessmentSourceSummary,
  selfAssessmentWorkings,
  TAPER_NOTE_END,
  TAPER_NOTE_FROM,
  TAPER_NOTE_START,
  type TaperNote,
  type TaxRecordGroup,
  taxYearFromParam,
  taxYearToParam,
  uniformRentalShare,
} from "./self-assessment-page.js";
export {
  getCategoriesForSource,
  getPreviousTaxYear,
  getTaxYearForRecordDate,
  isPersonalPensionRecord,
  isRecordActiveInTaxYear,
  PERSONAL_PENSION_CATEGORY,
  rentalSharesFromAccounts,
  type TaxCalculationResult,
  type TaxRecord,
  type TaxRecordFields,
  type TaxSource,
} from "./tax-calculator.js";
export {
  selectInvoicesInSelfAssessment,
  type InvoicesInSelfAssessment,
} from "./invoices-in-self-assessment.js";
export type { TaxEstimateMissingFact } from "./tax-estimate-inputs.js";
export {
  estimateShareNotice,
  selectTaxPot,
  type TaxPot,
  type TaxPotBill,
  type TaxPotPayment,
} from "./tax-pot.js";
export { getCurrentUKTaxYear } from "./tax-rules.js";
export { SUPPORTED_UK_TAX_YEARS } from "./types.js";
export type {
  AllowanceComparison,
  PaymentsOnAccountReason,
  PropertyAllowanceExclusion,
  TradingAllowanceExclusion,
} from "./uk-self-assessment.js";
export {
  getUkCalendarDate,
  getUkTaxYearContext,
  ratesContextForYear,
  type UkTaxYearContext,
} from "./uk-tax-year-calendar.js";
