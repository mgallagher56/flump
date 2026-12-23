/**
 * The Retirement plan page on its own (`@flump/finance-engine/retirement`), for the mobile app
 * (E12 S21). Metro does not drop unused exports, so importing the package root bundles all of it,
 * including the tax vector catalogue. This entry reaches the retirement engine, its income tax
 * (`retirement-tax.ts`) and the UK tax year rules, but no vector catalogue, no sign-off check, no
 * take-home or take-home what-if, not the Pension page, the picture builder or the health score:
 * `retirement-entry.test.ts` keeps all seven out. The contribution input's rules and words come
 * from `contribution-phrases.ts`, which the Pension page re-exports.
 */

export { applyBudgetEntryShare, resolveBudgetEntrySharePercent } from "./budget-entry-share.js";
export { type AccountDetailInput, toSnapshotRows } from "./check-in.js";
export {
  contributionInputMax,
  contributionMonthlyHint,
  contributionSliderHelper,
  MAX_CONTRIBUTION_PERCENT,
} from "./contribution-phrases.js";
export { budgetEntryFromRow, type BudgetRowLike } from "./picture/budget-rows.js";
export {
  buildRetirementPlanInput,
  type BuildRetirementPlanInputArgs,
  type RetirementBudgetLine,
  retirementBudgetLines,
  type RetirementInputBuildResult,
  type RetirementInputOverrides,
  type RetirementSavedPlanInput,
} from "./retirement-input.js";
export {
  computeRetirementPlan,
  contributionPercentDigits,
  formatEstimateOrNil,
  formatMonthKey,
  formatRuleDate,
  formatSignedEstimate,
  incomeTaxNotes,
  isRetirementSelfEmployed,
  type PotChartRow,
  potChartRows,
  potChartSummary,
  potChartYearFigure,
  type PoundsFormatter,
  parseRetirementAmount,
  parseRetirementRate,
  parseRetirementWhole,
  pensionAccessNotes,
  PLAN_TO_AGE_LABEL,
  RETIREMENT_EXTRA_MONTHLY_MAX,
  RETIREMENT_GROWTH_CASES,
  RETIREMENT_PLAN_SAVED,
  RETIREMENT_POT_CHART_COPY,
  RETIREMENT_SPENDING_STEPS_MAX,
  type RetirementAccountRow,
  retirementArgsFromRows,
  retirementArgsFromSaved,
  type RetirementBudgetLineRow,
  type RetirementCaseRow,
  type RetirementComputed,
  type RetirementDrawer,
  type RetirementFormMessage,
  retirementFormMessage,
  retirementHeadlineIncome,
  type RetirementHero,
  type RetirementHeroAction,
  type RetirementInputBounds,
  type RetirementLowerPayView,
  type RetirementPage,
  type RetirementPageInput,
  type RetirementPageRows,
  type RetirementPeriod,
  type RetirementPlanForm,
  retirementPlanFormSeed,
  type RetirementPlanSaveBody,
  type RetirementFormRowError,
  retirementPlanSaveBody,
  type RetirementPlanSaveResult,
  retirementSpendingStepName,
  retirementPlanVersion,
  retirementRatePercent,
  retirementRateText,
  type RetirementSavedData,
  type RetirementSaveMessages,
  retirementSaveMessages,
  type RetirementScenario,
  type RetirementScenarioInput,
  type RetirementScenarioRow,
  type RetirementScenarioValues,
  type RetirementSpendingStepForm,
  type RetirementStrip,
  type RetirementStatePensionField,
  type RetirementStripCard,
  type RetirementTargetMode,
  retirementWholePounds,
  retirementWorkplaceSalaryNotSet,
  type RetirementYearRow,
  selectRetirementPage,
  selectRetirementScenario,
  selfEmployedPensionLines,
  taxYearInSentence,
  UNTIL_AGE_PREFIX,
  untilAgeText,
  unusedPensionSavingsLines,
  unusedPensionSavingsNotice,
  withSpendingStepAdded,
  WORKPLACE_SALARY_NOT_SET_TEXT,
  workplaceNote,
} from "./retirement-page.js";
export type { RetirementWithdrawalMethod } from "./retirement-tax.js";
export {
  type BudgetLineRetirementStatus,
  calculateRetirementPlan,
  DEFAULT_RETIREMENT_GROWTH_CASES,
  DEFAULT_RETIREMENT_INFLATION_RATE,
  doesAccountCountTowardsRetirement,
  type RetirementAccumulationPoint,
  type RetirementGrowthBand,
  type RetirementGrowthCase,
  type RetirementPlanResult,
  type RetirementSpendingStep,
  selectRetirementCountedSeries,
} from "./retirement.js";
export { formatEstimate, roundEstimate } from "./round-estimate.js";
export {
  arePensionInheritanceRulesInForce,
  UK_PENSION_INHERITANCE_RULES,
  UK_SELF_EMPLOYED_PENSION_RULES,
  type UkPensionInheritanceRules,
  type UkSelfEmployedPensionRules,
} from "./uk-pension-death-rules.js";
export {
  getUkPensionAllowances,
  getUkStatePensionRules,
  getUkTaxYearRules,
  reliefAtSourceGross,
  resolveUkTaxYear,
} from "./uk-tax-year.js";
export {
  contributionMonthlyFromPercent,
  UK_QUALIFYING_EARNINGS_LOWER,
  UK_QUALIFYING_EARNINGS_UPPER,
  workplacePensionFromProfile,
  workplaceSalaryNotSet,
  type WorkplacePensionInput,
} from "./workplace-pension.js";
