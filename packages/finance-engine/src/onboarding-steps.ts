/**
 * The onboarding steps' ids alone (`@flump/finance-engine/onboarding-steps`). It imports nothing,
 * so the web app's entry bundle, which checks a `setup-step` visit count against it, carries no
 * engine code; `onboarding-steps.test.ts` keeps it that way.
 */
export const STEP_IDS = ["income", "housing", "savings", "review"] as const;
export type StepId = (typeof STEP_IDS)[number];
