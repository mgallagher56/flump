import { ASSUMED_PROMO_REVERT_APR_PCT } from "@flump/finance-engine/debt";
import type {
  NextYears,
  NextYearsKind,
  NextYearsNote,
  NextYearsRow,
} from "@flump/finance-engine/plans";
import { budgetMonthLabel } from "./budget.js";
import { PLAN_RESULT } from "./planAChange.js";
import { PLAN_NAMES } from "./planNames.js";

/** The advice policy fixes every word here. No sentence holds an amount. */
export const NEXT_YEARS = {
  title: PLAN_NAMES.nextFewYears,
  intro:
    "This list puts the dates Flump already has for your budget, savings goals and debts in date order.",
  plus: "This list is part of Flump Plus.",
  plusLink: "See Flump Plus",
  showPlan: "Show changes from a plan",
  noPlan: "No plan",
  later: "Later",
  emptyTitle: "No dates to show yet",
  empty:
    "Dates appear here once a budget line has a start or end month, or a savings goal has an estimated date.",
  goalsFailed: "Your savings goals did not load. They are not in this list.",
  assumptions: "How the estimates are worked out",
} as const;

/** What a row is, said before anything else in it; a saved date has none. */
export const NEXT_YEARS_BASIS: Readonly<Record<NextYearsRow["basis"], string | null>> = {
  saved: null,
  estimate: "Estimate",
  plan: "Illustration",
};

const ROW_WORDS: Readonly<Record<NextYearsKind, (name: string) => string>> = {
  lineStarts: (name) => `${name} starts.`,
  lineEnds: (name) => `${name} ends.`,
  lineOneMonth: (name) => `${name} counts in this month only.`,
  yearlyBill: (name) => `${name} is due.`,
  oneOffCost: (name) => `${name} is due.`,
  oneOffIn: (name) => `${name} comes in.`,
  fixedRateEnds: (name) => `The fixed rate on ${name} ends.`,
  goalReached: (name) => `${name} could be reached.`,
  accountGoalReached: (name) => `The goal on ${name} could be reached.`,
  debtPaidOff: (name) => `${name} could be paid off.`,
  mortgagePaidOff: (name) => `${name} could be paid off.`,
  planStarts: (name) => `${name} starts in this plan.`,
  planEnds: (name) => `${name} ends in this plan.`,
  planOneMonth: (name) => `${name} is in this plan for this month only.`,
  planChanges: (name) => `${name} changes in this plan.`,
  planChangeEnds: (name) => `The change to ${name} ends in this plan.`,
  planStops: (name) => `${name} stops in this plan.`,
  planPaused: (name) => `${name} is paused in this plan.`,
  planPauseEnds: (name) => `The pause on ${name} ends in this plan.`,
};

export const nextYearsRowWords = ({ kind, name }: Pick<NextYearsRow, "kind" | "name">): string =>
  ROW_WORDS[kind](name);

export const nextYearsRowDate = ({ month }: NextYearsRow, isLater: boolean): string =>
  isLater ? month.slice(0, 4) : (budgetMonthLabel(month).split(" ")[0] ?? "");

const NOTE_WORDS: Readonly<Record<NextYearsNote, (lastYear: number) => string>> = {
  goals: () =>
    "A savings goal uses the account's balance today. Its monthly saving and interest rate stay as saved.",
  debts: () =>
    "Cards and loans use your saved balances, APRs and payments. No new borrowing is added. A paid-off debt's payment moves to the next debt.",
  promoRevertAssumed: () =>
    `Assumes ${ASSUMED_PROMO_REVERT_APR_PCT}% APR once a 0% deal ends when no revert rate is saved.`,
  minimumEstimated: () => "Where no minimum payment is saved, an estimate is used.",
  mortgage: () =>
    "A mortgage uses the years left saved on it, counted from this month. No overpayments are added.",
  yearlyBills: () => "A yearly bill is listed in each month it is due over the next 12 months.",
  later: (lastYear) => `Dates after ${lastYear} are listed by year.`,
  plan: () =>
    "Changes from a plan are listed as the plan saved them. They move no other date in this list.",
};

/** What the list's own rows rest on, then whose accounts are never in it. */
export const nextYearsNotes = ({ notes, lastYear }: NextYears): Array<string> => [
  ...notes.map((note) => NOTE_WORDS[note](lastYear)),
  PLAN_RESULT.childrenOut,
];
