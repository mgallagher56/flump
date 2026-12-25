/**
 * The names the plan pages share with the Flump Plus page, in a file of their own so that page does
 * not load the rest of the plans' words.
 */
import type { PlanTry } from "@flump/finance-engine/plans";

export const PLAN_NAMES = {
  yourPlans: "Your plans",
  thingsToTry: "Things you could try",
  nextFewYears: "Your next few years",
  yours: "Your figures",
  withPlan: "With this plan",
  illustration: "Illustration",
  estimate: "Estimate",
} as const;

export const TRY_NAME: Readonly<Record<PlanTry, string>> = {
  newAmount: "A different amount for one cost",
  pause: "A pause on one cost",
  setAside: "A different amount set aside each month",
  moveOneOff: "A one-off cost in a different month",
  extraMoney: "Extra money coming in",
};
