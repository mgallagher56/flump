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
  isOnboardingFieldShown,
  MODULE_LABELS,
  type OnboardingAccountPayload,
  type OnboardingArea,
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
  onboardingSteps,
  onboardingTakeHomeFacts,
  type OnboardingValues,
  ownsHome,
  setupReason,
  type SetupReason,
  REVIEW_STEP,
  STEP_IDS,
  type StepId,
  type StepOutcome,
  stepHasEntries,
  stepperStates,
  valuesFromProfile,
  withoutClosedAreaAnswers,
  withoutUkAnswers,
} from "./onboarding.js";
export { heldSeedKeys, isHomeAccount } from "./onboarding-held.js";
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
