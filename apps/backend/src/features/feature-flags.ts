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
  plus: "off",
  ask: "off",
  driveReceipts: "off",
  receiptReading: "off",
  parentalLeave: "off",
  splitCosts: "off",
  dateReminders: "off",
  helpSignposts: "off",
  breathingRoomTarget: "off",
  taxPot: "off",
  yourYear: "off",
  homeWidget: "off",
  mailingList: "off",
  overpayBesidePension: "off",
  business: "off",
  allowances: "off",
  retirementMonthly: "off",
  retirementLowerPay: "off",
};

/** The state the owner set, else the default. */
export function stateOf(
  key: FeatureKey,
  saved: ReadonlyMap<FeatureKey, FeatureState>,
): FeatureState {
  return saved.get(key) ?? FEATURE_DEFAULTS[key];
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
  return FEATURE_KEYS.filter((key) => isOnFor(stateOf(key, saved), tester));
}
