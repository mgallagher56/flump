/**
 * Onboarding and Home setup checklist (`@flump/finance-engine/onboarding`), for the mobile app
 * (E12 S15). Kept out of the package root's direct consumer imports on mobile so Metro never pulls
 * the tax vector catalogue or the retirement engine.
 */

export { estimateHomeEquity, type HomeEquity, type HomeEquityInput } from "./home-equity.js";
export {
  AGE_ERROR,
  AGE_MAX,
  AGE_MIN,
  applyHousingStatusChange,
  birthYearFromAge,
  buildOnboardingSeedJobs,
  deriveOnboardingSummary,
  draftFromValues,
  HOUSING_STATUSES,
  type HousingStatus,
  type EmploymentType,
  type IncomeMode,
  inferModules,
  INITIAL_VALUES,
  isInvalidAge,
  MODULE_LABELS,
  type OnboardingAccountPayload,
  type OnboardingBudgetEntryPayload,
  type OnboardingMortgagePayload,
  type OnboardingMortgageWithHomeJob,
  type OnboardingPageKey,
  type OnboardingProfilePatch,
  type OnboardingProfileSnapshot,
  type OnboardingRecordJob,
  type OnboardingSeedInput,
  type OnboardingSeedJob,
  type OnboardingStudentLoanPlan,
  type OnboardingSummary,
  type OnboardingTaxRegion,
  onboardingProfileUpdate,
  onboardingTakeHomeFacts,
  type OnboardingValues,
  OPTIONAL_STEPS,
  ownsHome,
  REVIEW_STEP,
  STEP_IDS,
  STEP_LABELS,
  type StepId,
  type StepOutcome,
  STEPPER_LABELS,
  stepHasEntries,
  stepperStates,
  valuesFromProfile,
} from "./onboarding.js";
export {
  buildSetupChecklistSteps,
  type ChecklistStep,
  type ChecklistStepKey,
  deriveSetupChecklistFlagsFromRows,
  type SetupChecklistInputs,
  type SetupChecklistRowFlags,
  selectSetupChecklistSteps,
} from "./setup-checklist.js";
export { getUkTaxYearContext, type UkTaxYearContext } from "./uk-tax-year-calendar.js";
