import type { PayPage } from "./pay-page.js";

export const PLAN_STARTERS = [
  "bigCost",
  "lowerPay",
  "newPay",
  "selfEmployed",
  "incomeStopped",
  "costUp",
  "moveHome",
  "haveChild",
  "addLine",
  "changeLine",
  "stopLine",
] as const;
export type PlanStarter = (typeof PLAN_STARTERS)[number];

/** The starters offered on this saved pay. Going self-employed uses UK rules, so it is UK only. */
export const planStartersFor = (pay: PayPage | null): ReadonlyArray<PlanStarter> =>
  PLAN_STARTERS.filter((starter) => starter !== "selfEmployed" || pay?.worksOutPay === true);
