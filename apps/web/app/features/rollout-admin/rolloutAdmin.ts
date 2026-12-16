import { FEATURE_REVIEW_STEPS, FEATURE_STATES } from "@flump/api-contract";
import type {
  FeatureKey,
  FeatureReviewDto,
  FeatureReviewStep,
  FeatureState,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";

/** The rollout page route, whose action sets a state and keeps the review records. */
export const ROLLOUT_ACTION = "/app/features";

/** The readable name of each area, as the rollout page shows it. */
export const FEATURE_NAME: Readonly<Record<FeatureKey, string>> = {
  pay: "Take-home pay",
  budget: "Budget",
  checkIn: "Monthly check-in",
  calculators: "Calculators",
  savings: "Savings",
  savingsGoals: "Savings goals",
  accountsList: "Accounts",
  netWorthHistory: "Net worth history",
  debt: "Debt",
  mortgage: "Mortgage",
  mortgageEstimates: "Mortgage estimates",
  pension: "Pension",
  retirement: "Retirement plan",
  selfAssessment: "Self Assessment",
  workLog: "Work log and invoicing",
  imports: "Imports",
  bankSync: "Connected banks",
  connectAi: "Connect AI",
  household: "Household",
};

export const STATE_LABEL: Readonly<Record<FeatureState, string>> = {
  off: "Off",
  testers: "Testers",
  on: "On",
};

export const STATE_OPTIONS: ReadonlyArray<{ value: FeatureState; label: string }> =
  FEATURE_STATES.map((state) => ({ value: state, label: STATE_LABEL[state] }));

/** The review gate's steps, in the order the checklist shows them. */
export const STEP_LABEL: Readonly<Record<FeatureReviewStep, string>> = {
  walkThrough: "Walk-through on web and phone",
  automatedTests: "Automated tests green",
  accessibility: "Accessibility check",
  copy: "Copy check",
  signOff: "Tax or legal wording signed off (where it applies)",
  phoneOffline: "Offline use and updates checked on a real phone",
  testerWeek: "Two testers for a week, no blocking bugs",
};

export const STEP_OPTIONS: ReadonlyArray<{ value: FeatureReviewStep; label: string }> =
  FEATURE_REVIEW_STEPS.map((step) => ({ value: step, label: STEP_LABEL[step] }));

/** The steps with no review record yet, in checklist order. */
export function missingSteps(
  reviews: ReadonlyArray<Pick<FeatureReviewDto, "step">>,
): Array<FeatureReviewStep> {
  const recorded = new Set(reviews.map((review) => review.step));
  return FEATURE_REVIEW_STEPS.filter((step) => !recorded.has(step));
}

/** True when `to` lets more people in than `from` (off, then testers, then on). */
export function isMoveUp(from: FeatureState, to: FeatureState): boolean {
  return FEATURE_STATES.indexOf(to) > FEATURE_STATES.indexOf(from);
}

const DATE = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});

/**
 * 4 Dec 2026, for a YYYY-MM-DD date (that calendar day) or a full timestamp (its UK calendar day,
 * so a server and browser agree and a change just after midnight in summer shows the right day).
 */
export function formatRolloutDate(value: string): string {
  const calendar = /^\d{4}-\d{2}-\d{2}$/.test(value) ? value : ukDayOf(value);
  const date = calendar ? new Date(`${calendar}T00:00:00Z`) : null;
  return date && !Number.isNaN(date.getTime()) ? DATE.format(date) : value;
}

/** The UK calendar day of a timestamp, or null when it is not one. */
function ukDayOf(value: string): string | null {
  const at = new Date(value);
  return Number.isNaN(at.getTime()) ? null : getUkCalendarDate(at);
}
