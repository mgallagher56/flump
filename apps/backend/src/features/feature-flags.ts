import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey, FeatureState } from "@flump/api-contract";

/**
 * The state of each area when the owner has set none (no `feature_states` row). Every area that
 * existed when the flags arrived (12 Dec 2026) is `on`, so adding the flags changed nothing for
 * anyone. An area added later starts `off` here, so it is never shown before it has been reviewed.
 */
export const FEATURE_DEFAULTS: Readonly<Record<FeatureKey, FeatureState>> = {
  pay: "on",
  budget: "on",
  budgetDates: "off",
  checkIn: "on",
  calculators: "on",
  savings: "on",
  savingsGoals: "on",
  accountsList: "on",
  netWorthHistory: "on",
  debt: "on",
  mortgage: "on",
  mortgageEstimates: "on",
  pension: "on",
  retirement: "on",
  selfAssessment: "on",
  workLog: "on",
  imports: "on",
  bankSync: "on",
  connectAi: "on",
  household: "on",
  aiSetUp: "off",
  allowances: "off",
  ask: "off",
  breathingRoomTarget: "off",
  business: "off",
  clearView: "off",
  dateReminders: "off",
  driveReceipts: "off",
  exampleView: "off",
  goalsInOrder: "off",
  helpSignposts: "off",
  homeCharts: "off",
  homeWidget: "off",
  mailingList: "off",
  moneyInOut: "off",
  nextYearPlan: "off",
  overpayBesidePension: "off",
  parentalLeave: "off",
  plans: "off",
  plus: "off",
  plusForTwo: "off",
  receiptReading: "off",
  retirementFinalSalary: "off",
  retirementLifetimeIsa: "off",
  retirementLowerPay: "off",
  retirementMonthly: "off",
  retirementSpendingByAge: "off",
  splitCosts: "off",
  taxPot: "off",
  viewAccess: "off",
  yearPlan: "off",
  yearlyBills: "off",
  yourYear: "off",
};

/** The state the owner set, else the default. */
export function stateOf(
  key: FeatureKey,
  saved: ReadonlyMap<FeatureKey, FeatureState>,
): FeatureState {
  return saved.get(key) ?? FEATURE_DEFAULTS[key];
}

/** An area that is part of another one: never open to more people than the area it belongs to. */
const PART_OF: Partial<Record<FeatureKey, FeatureKey>> = {
  nextYearPlan: "plans",
  plans: "budgetDates",
  plusForTwo: "plus",
};

const OPENNESS: Readonly<Record<FeatureState, number>> = { off: 0, testers: 1, on: 2 };

/** The state that applies: the area's own, held to that of the area it is part of. */
export function effectiveStateOf(
  key: FeatureKey,
  saved: ReadonlyMap<FeatureKey, FeatureState>,
): FeatureState {
  const own = stateOf(key, saved);
  const whole = PART_OF[key];
  if (!whole) {
    return own;
  }
  const outer = effectiveStateOf(whole, saved);
  return OPENNESS[outer] < OPENNESS[own] ? outer : own;
}

/** Whether an area in `state` is on for a caller: `testers` only for a tester, `on` for all. */
export function isOnFor(state: FeatureState, tester: boolean): boolean {
  if (state === "on") {
    return true;
  }
  return state === "testers" && tester;
}

/** The areas on for a caller, in `FEATURE_KEYS` order. */
export function featuresOnFor(
  saved: ReadonlyMap<FeatureKey, FeatureState>,
  tester: boolean,
): Array<FeatureKey> {
  return FEATURE_KEYS.filter((key) => isOnFor(effectiveStateOf(key, saved), tester));
}
