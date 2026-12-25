import { isBudgetMonth } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";

export const MAX_PLAN_CHANGES = 20;
export const MAX_PLAN_NAME_LENGTH = 60;
/** The furthest month a plan can name, counted from this month: a plan shows two years. */
export const PLAN_MONTHS_AHEAD = 24;
export const MAX_PLAN_PERCENT = 1000;

export type PlanFrequency = "monthly" | "annual" | "weekly";

/** The budget line a change is about. */
export type PlanLineRef =
  | { entryId: string; link?: undefined }
  | { link: "take_home" | "housing"; entryId?: undefined };

/** A line that is not in the budget. One month only when `endMonth` is `startMonth`. */
export interface PlanAddedLine {
  id: string;
  kind: "add";
  name: string;
  category: string;
  isIncome: boolean;
  isEssential: boolean;
  amount: number;
  frequency: PlanFrequency;
  startMonth: BudgetMonth;
  endMonth: BudgetMonth | null;
}

/** A new amount on a line, for good or up to and including `toMonth`. */
export interface PlanAmountChange {
  id: string;
  kind: "amount";
  line: PlanLineRef;
  /** The line's name when the change was made, shown if the line is later deleted. */
  lineName: string;
  /** Either a new amount with how often it is paid, or a percentage added to the line's own. */
  to: { amount: number; frequency: PlanFrequency } | { percent: number };
  fromMonth: BudgetMonth;
  toMonth: BudgetMonth | null;
}

/** A line that stops for good, or pauses up to and including `toMonth`. */
export interface PlanStop {
  id: string;
  kind: "stop";
  line: PlanLineRef;
  lineName: string;
  fromMonth: BudgetMonth;
  toMonth: BudgetMonth | null;
}

export type PlanChange = PlanAddedLine | PlanAmountChange | PlanStop;

export function planChangeMonths(change: PlanChange): {
  from: BudgetMonth;
  to: BudgetMonth | null;
} {
  return change.kind === "add"
    ? { from: change.startMonth, to: change.endMonth }
    : { from: change.fromMonth, to: change.toMonth };
}

/** Whether a change's months are real and in order. */
export function planChangeMonthsValid(change: PlanChange): boolean {
  const { from, to } = planChangeMonths(change);
  return isBudgetMonth(from) && (to === null || (isBudgetMonth(to) && to >= from));
}
