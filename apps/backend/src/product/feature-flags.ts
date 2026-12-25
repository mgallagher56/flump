import { FEATURE_KEYS } from "@flump/api-contract";
import type { FeatureKey, FeatureState } from "@flump/api-contract";
import type { Switches } from "../features/switches";
import { MORTGAGE_AREA } from "../modules/finance/mortgage-area";
import { envAllows, envAllowsEveryone } from "./env-ceilings";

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
  mortgage: MORTGAGE_AREA.defaults.mortgage,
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
  appColours: "off",
  ask: "off",
  breathingRoomTarget: "off",
  business: "off",
  clearView: "off",
  dateReminders: "off",
  driveReceipts: "off",
  exampleView: "off",
  goalsInOrder: "off",
  helpCentre: "off",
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

/** An area that is part of another one: never open to more people than the area it belongs to. */
const PART_OF: Partial<Record<FeatureKey, FeatureKey>> = {
  nextYearPlan: "plans",
  plans: "budgetDates",
  plusForTwo: "plus",
};

/** Flump's areas, for the shared rollout flags (SwitchesModule.forRoot). */
export const FLUMP_SWITCHES: Switches = {
  keys: FEATURE_KEYS,
  defaults: FEATURE_DEFAULTS,
  partOf: PART_OF,
  envAllows,
  envAllowsEveryone,
};
