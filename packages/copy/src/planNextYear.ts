import type {
  NextYear,
  NextYearLine,
  NextYearRisen,
  PlanFrequency,
} from "@flump/finance-engine/plans";
import { budgetMonthLabel, calendarMonthName, exactMoney, perFrequency } from "./budget.js";

/** "Plan next year". Its words load with the form. No percentage or amount is ever suggested. */
export const PLAN_NEXT_YEAR = {
  years: ({ from, to }: NextYear) =>
    `This plans ${budgetMonthLabel(from)} to ${budgetMonthLabel(to)}.`,
  leftOut:
    "Savings lines and debt payments stay as they are here. Another change can be added to the plan for those.",
  empty: "There are no lines to ask about for next year.",
  income: "Money in",
  housing: "Housing",
  groups: "Bills and expenses",
  renewals: "Yearly bills",
  oneOffs: "One-off costs",
  ending: "Lines that end",
  endingHint: "These lines already have an end month in your budget.",
  same: "Same",
  changes: "Changes",
  sameOrChanges: (name: string) => `${name} next year`,
  now: (amount: number, frequency: PlanFrequency) =>
    `It is ${exactMoney(amount)} ${perFrequency(frequency)} in your budget.`,
  notSet: "It is not set in your budget.",
  newAmount: {
    monthly: "New amount a month",
    annual: "New amount a year",
    weekly: "New amount a week",
  },
  incomeHint: "Type the amount after any tax. Flump does not work out tax here.",
  jointHint: "Type the whole amount on this line. Your share is taken from it.",
  from: "First month",
  percent: "Percentage more",
  /** Tells a field from the others with the same label, for a screen reader. */
  fieldOf: (label: string, name: string) => `${label}, ${name}`,
  later: (amount: number, frequency: PlanFrequency, month: string) =>
    `Your budget changes it to ${exactMoney(amount)} ${perFrequency(frequency)} from ${budgetMonthLabel(month)}.`,
  replacesLater:
    "From the first month you pick, this amount is used in place of later ones in your budget.",
  replacesLaterBill: "This amount is used in place of later ones in your budget.",
  risen: (was: number, amount: number, frequency: PlanFrequency) =>
    `${exactMoney(was)} becomes ${exactMoney(amount)} ${perFrequency(frequency)}.`,
  risenLater: ({ from, was, amount }: NextYearRisen, frequency: PlanFrequency) =>
    `From ${budgetMonthLabel(from)}, ${exactMoney(was)} becomes ${exactMoney(amount)} ${perFrequency(frequency)}.`,
  whichLines: "Which lines go up?",
  noAmount: "This line is not set, so it cannot take a percentage.",
  billDue: (name: string, months: ReadonlyArray<string>) => {
    const names = months.map((month) => calendarMonthName(Number(month.slice(5))));
    const last = names.pop() ?? "";
    return `${name} is due in ${names.length > 0 ? `${names.join(", ")} and ${last}` : last}`;
  },
  renewalNow: (amount: number) => `It is ${exactMoney(amount)} in your budget.`,
  renewalNext: (name: string) => `${name} next year`,
  renewalHint: "Leave it empty if it stays the same.",
  oneOff: (name: string, amount: number, month: string) =>
    `Your budget has ${exactMoney(amount)} for ${name} in ${budgetMonthLabel(month)}.`,
  oneOffAgain: (name: string, month: string) => `Add ${name} for ${budgetMonthLabel(month)}`,
  endsFirst: (month: string) => `It ends in ${budgetMonthLabel(month)}.`,
  planned: (name: string) =>
    `${name} already changes in this plan. That change can be edited in the plan.`,
  ends: (name: string, month: string) => `${name} ends in ${budgetMonthLabel(month)}`,
  totals: ({ from, to }: NextYear) => `${budgetMonthLabel(from)} to ${budgetMonthLabel(to)}`,
  figure: "Over the year",
  moneyIn: "Money in",
  goingOut: "Going out",
  saved: "Saved",
  leftOver: "Left over",
  shortMonths: "Short months",
  noTotals: "The year cannot be added up while a line in your budget is not set.",
} as const;

/** What to put right in one answer. */
export const NEXT_YEAR_PROBLEM = {
  amount: "Enter an amount. It can be 0.",
  from: "Pick the first month.",
  percent: "Enter a percentage above 0 and up to 1,000.",
  picked: "Tick at least one line.",
  noLine:
    "No line here can go up from that month. Pick an earlier month, or clear the percentage and the month.",
} as const;

/** What a line says under its tick box: its amount, or what the percentage makes of it. */
export const nextYearLineNote = (
  { amount, frequency, changes, to }: NextYearLine,
  [first, ...later]: ReadonlyArray<NextYearRisen>,
  canRise: boolean,
): string => {
  const COPY = PLAN_NEXT_YEAR;
  if (first) {
    return [
      COPY.risen(first.was, first.amount, frequency),
      ...later.map((one) => COPY.risenLater(one, frequency)),
    ].join(" ");
  }
  if (amount === null) {
    return COPY.noAmount;
  }
  return [
    COPY.now(amount, frequency),
    ...changes.map((one) => COPY.later(one.amount, frequency, one.month)),
    ...(canRise ? [] : [COPY.endsFirst(to)]),
  ].join(" ");
};
