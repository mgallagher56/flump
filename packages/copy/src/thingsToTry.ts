import type { PlanStarterDraft, PlanTry, TryFigure, TryResult } from "@flump/finance-engine/plans";
import { formatCurrency } from "@flump/format";
import { budgetMonthLabel } from "./budget.js";
import { PLAN_NEXT_YEAR_FORM, PLAN_STARTER_DETAIL, PLAN_STARTER_NAME } from "./planAChange.js";
import { NO_YEAR_TOTAL } from "./yearPlanShared.js";

const pounds = (value: number) => formatCurrency(Math.abs(value));

/** The advice policy fixes every word here: the same list and order for everyone. */
export const THINGS_TO_TRY = {
  title: "Things you could try",
  description: "Each one opens a plan where you type the change. Your budget stays as it is.",
  /** Everyone sees it while Flump Plus is on sale. */
  plus: "These are part of Flump Plus.",
  noLine: "No line in your budget fits this.",
  cost: "Which cost?",
  savingsLine: "Which savings line?",
  setAside: "New amount each month",
  extra: "Amount each month",
  newMonth: "New month",
} as const;

export const TRY_NAME: Readonly<Record<PlanTry, string>> = {
  newAmount: "A different amount for one cost",
  pause: "A pause on one cost",
  setAside: "A different amount set aside each month",
  moveOneOff: "A one-off cost in a different month",
  extraMoney: "Extra money coming in",
};

export const TRY_DETAIL: Readonly<Record<PlanTry, string>> = {
  newAmount: "One line in your budget has a new amount from a month you pick.",
  pause: "One line in your budget stops between two months you pick.",
  setAside: "One of your savings lines has a new amount from a month you pick.",
  moveOneOff: "One one-off cost moves to a month you pick.",
  extraMoney: "An amount you type comes in between two months you pick.",
};

/** What an open form is called, and what it does. */
export const planFormWords = (draft: PlanStarterDraft): { name: string; detail: string } =>
  draft.starter === "tryOne"
    ? { name: TRY_NAME[draft.option], detail: TRY_DETAIL[draft.option] }
    : draft.starter === "nextYear"
      ? PLAN_NEXT_YEAR_FORM
      : { name: PLAN_STARTER_NAME[draft.starter], detail: PLAN_STARTER_DETAIL[draft.starter] };

function besideYours(yours: number, withPlan: number): string {
  const difference = withPlan - yours;
  return difference === 0
    ? "That is the same as your figures."
    : `That is ${pounds(difference)} ${difference > 0 ? "more" : "less"} than your figures.`;
}

function leftOverWords(figure: TryFigure): string {
  if (figure.status !== "known") {
    return figure.status === "noIncome" ? NO_YEAR_TOTAL.noIncome : NO_YEAR_TOTAL.notSet;
  }
  const yours = Math.round(figure.yours);
  const withPlan = Math.round(figure.withPlan);
  if (yours >= 0 && withPlan >= 0) {
    return `With this change, ${pounds(withPlan)} is left over in the next 12 months. ${besideYours(yours, withPlan)}`;
  }
  return [
    withPlan < 0
      ? `With this change, the next 12 months are short by ${pounds(withPlan)}.`
      : `With this change, the next 12 months have ${pounds(withPlan)} left over.`,
    yours < 0
      ? `Your figures are short by ${pounds(yours)}.`
      : `Your figures have ${pounds(yours)} left over.`,
  ].join(" ");
}

/** The result of one option: set aside first where it changes, then left over. */
export function tryResultWords({ to, setAside, leftOver }: TryResult): Array<string> {
  const left = leftOverWords(leftOver);
  if (setAside?.status !== "known") {
    return [left];
  }
  const yours = Math.round(setAside.yours);
  const withPlan = Math.round(setAside.withPlan);
  return [
    `With this change, ${pounds(withPlan)} is set aside by the end of ${budgetMonthLabel(to)}. ${besideYours(yours, withPlan)}`,
    left,
  ];
}
