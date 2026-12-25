import type {
  PlanBalance,
  PlanChange,
  PlanCover,
  PlanDraftWords,
  PlanStarter,
} from "@flump/finance-engine/plans";
import { formatCurrency, formatMonthYear } from "@flump/format";
import { categoryLabel } from "./budgetShared.js";
import { PLAN_NAMES } from "./planNames.js";

const pounds = (value: number) => formatCurrency(value);
const poundsAndPence = (value: number) =>
  formatCurrency(value, undefined, { fractionDigits: Number.isInteger(value) ? 0 : 2 });
const month = (value: string) => formatMonthYear(`${value}-01`, { month: "long" });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export const PLAN_A_CHANGE = {
  nameProblem: "Enter a name.",
  title: "Plan a change",
  intro: "Try a change to your budget and see the next two years beside your own figures.",
  unchanged: "Your budget stays as it is.",
  newPlan: "New plan",
  yourPlans: PLAN_NAMES.yourPlans,
  noPlans: "You have no saved plans yet.",
  back: "Back to Plan a change",
  name: "Plan name",
  changes: "Changes in this plan",
  noChanges: "Add a change to see what it does.",
  addChange: "Add a change",
  addAnother: "Add another change",
  editChange: (what: string) => `Edit ${what}`,
  removeChange: (what: string) => `Remove ${what}`,
  save: "Save plan",
  saved: "Plan saved",
  rename: "Rename",
  copy: "Copy",
  copyName: (name: string) => `Copy of ${name}`,
  delete: "Delete plan",
  deleteQuestion: (name: string) => `Delete ${name}?`,
  deleteDetail: "Your budget is not affected.",
  deleted: "Plan deleted",
  actionsFor: (name: string) => `Actions for ${name}`,
  edit: "Edit",
  remove: "Remove",
  /** Shown when the last change of a saved plan is removed. */
  needsChange: "A saved plan needs at least one change. You can delete the plan from the list.",
  conflict:
    "This plan was changed on another device, so it was not saved. Save again to keep what is here.",
  lastEdited: (date: string) => `Last edited ${date}`,
  full: "A plan can hold 20 changes. Remove one to add another.",
  /** Shown by the Save button, and only once it is pressed at the limit. */
  atLimit: (plans: number) =>
    `You have ${count(plans, "saved plan")} and Flump Plus can keep more.`,
  /** With no budget there is nothing to set a change beside. */
  noBudget: "Add your income and spending to Budget first. A plan is set beside them.",
  goToBudget: "Go to Budget",
  offline: "You are offline. You can try changes. Saving, using and deleting need a connection.",
} as const;

export const PLAN_RESULT = {
  illustration: PLAN_NAMES.illustration,
  estimate: PLAN_NAMES.estimate,
  yours: PLAN_NAMES.yours,
  bothSides: "Your figures beside this plan",
  withPlan: PLAN_NAMES.withPlan,
  periods: ["Next 12 months", "The 12 months after"],
  leftOver: "Left over",
  shortMonths: "Short months",
  setAside: "Set aside by the end",
  savingsBalance: "Savings balance",
  breathingRoom: "Breathing room at the end",
  notSet: "Not set",
  monthByMonth: "Month by month",
  month: "Month",
  monthsCaption: (figure: string, period: 0 | 1) =>
    `${figure} in the ${period === 0 ? "next 12 months" : "12 months after"}`,
  moneyIn: "Money in",
  goingOut: "Going out",
  saved: "Saved",
  balanceBasis:
    "This starts from your savings accounts in Flump today and adds your savings lines. It leaves out interest and growth.",
  childrenOut: "Children's accounts are not counted.",
  linkedBasis:
    "Pay, rent and other linked figures stay as they are today, unless this plan changes them.",
} as const;

export const shortMonthsWords = (months: number): string =>
  months === 0 ? "None" : count(months, "month");

/** "Lowest: £1,250 in March 2027." Never a figure below £0. */
export function lowestBalanceWords(balance: PlanBalance): string {
  return balance.beyond > 0
    ? `Lowest: ${pounds(0)} from ${month(balance.lowestMonth)}. Short months would need ${pounds(balance.beyond)} more than your savings in Flump.`
    : `Lowest: ${pounds(balance.lowest)} in ${month(balance.lowestMonth)}.`;
}

export const endBalanceWords = (balance: PlanBalance): string =>
  `At the end: ${pounds(balance.end)} in ${month(balance.endMonth)}.`;

/** "£300 more than your figures", said the same way in both directions. */
export function differenceWords(yours: number, withPlan: number): string {
  const difference = Math.round(withPlan) - Math.round(yours);
  return difference === 0
    ? "The same as your figures"
    : `${pounds(Math.abs(difference))} ${difference > 0 ? "more" : "less"} than your figures`;
}

/** How far savings go, under a plan that stops income. */
export function coverWords(cover: PlanCover): Array<string> {
  if (cover.kind === "none") {
    return ["No short months in these 12 months."];
  }
  if (cover.kind === "all") {
    return ["Savings in Flump would cover every short month in these 12 months."];
  }
  const beyond = `From ${month(cover.firstUncovered)}, short months would need ${pounds(cover.beyond)} more than your savings in Flump.`;
  return cover.lastCovered === null
    ? [beyond]
    : [
        `Savings in Flump would cover ${count(cover.covered, "short month")} up to ${month(cover.lastCovered)}.`,
        beyond,
      ];
}

export const PLAN_STARTER_NAME: Readonly<Record<PlanStarter, string>> = {
  bigCost: "A big cost",
  lowerPay: "A spell of lower pay",
  newPay: "New hours or a new job",
  selfEmployed: "Going self-employed",
  incomeStopped: "If my income stopped",
  costUp: "If a cost went up",
  moveHome: "Moving home",
  haveChild: "Having a child",
  addLine: "Add a line",
  changeLine: "Change a line",
  stopLine: "Stop or pause a line",
};

export const PLAN_STARTER_DETAIL: Readonly<Record<PlanStarter, string>> = {
  bigCost: "You pay in one go or spread it over monthly payments.",
  lowerPay: "Different take-home pay between two months.",
  newPay: "Your take-home pay on new hours or new pay before tax.",
  selfEmployed: "What you expect to be left after costs and the estimated tax on it.",
  incomeStopped: "Some or all of your money in stops.",
  costUp: "It costs a new amount or a percentage more.",
  haveChild: "Changes to pay, money for children and any cost you type in.",
  moveHome: "The costs of the move and what you would pay each month after it.",
  addLine: "Money in or out that is not in your budget.",
  changeLine: "A new amount from a month you pick.",
  stopLine: "It stops for good or until a month you pick.",
};

/** The form that starts from the whole budget. It comes before the starters. */
export const PLAN_NEXT_YEAR_FORM = {
  name: "Plan next year",
  detail: "Your budget carries on into next year as it is. Say what changes.",
} as const;

export const PLAN_FORM = {
  whatChanges: "What would change?",
  costName: "What is it for?",
  costMonth: "Month you would pay",
  way: "How you would pay",
  wayOnce: "In one go",
  wayMonthly: "Some now and the rest monthly",
  cost: "Cost",
  paidNow: "Amount now",
  monthly: "Each month after that",
  payments: "Number of monthly payments",
  totalPaid: (total: number) => `Total paid: ${pounds(total)}`,
  totalHint: "This adds up the amounts you typed.",
  payLine: "Which pay?",
  lowerPayAmount: "Take-home pay each month",
  lowerPayHint: "Type the take-home pay you expect. Flump does not work out tax for this amount.",
  /** The phone marks a field that can be left empty in its label. */
  optional: (label: string) => `${label} (optional)`,
  jointPayHint:
    "Type the whole take-home pay on this line. Your share of a joint line is taken from it. Flump does not work out tax for this amount.",
  incomeLines: "Which money in stops?",
  stillIn: "Money that would still come in each month",
  stillInHint: "Type any amount you expect. Flump does not work it out or check it.",
  line: "Which line?",
  chooseLine: "Choose a line",
  noIncomeLines: "Add your money in to Budget first.",
  by: "How it goes up",
  byAmount: "New amount",
  byPercent: "Percentage",
  percent: "Percentage more",
  percentHint: (from: string | null) =>
    from === null ? "It goes up once in the month you pick." : `It goes up once in ${month(from)}.`,
  newAmount: "New amount",
  wholeAmount: "Type the whole amount. Your share of a joint line is taken from it.",
  lineName: "Name",
  moneyIn: "Money in",
  moneyOut: "Money out",
  category: "Category",
  essential: "Essential",
  amount: "Amount",
  frequency: "How often",
  once: "Once",
  from: "From",
  until: "Until",
  forGood: "No end",
  add: "Add to plan",
  update: "Update",
  cancel: "Cancel",
} as const;

export const PLAN_LINE_WORDS: PlanDraftWords = {
  firstPayment: (name) => `${name} first payment`,
  monthlyPayments: (name) => `${name} monthly payments`,
  stillIn: "Money still coming in",
  rent: "Rent",
  deposit: "Home deposit",
  mortgage: "Mortgage",
  propertyTax: (place) =>
    place === null
      ? "Tax on buying the home"
      : place === "ENGLAND_NI"
        ? "Stamp Duty"
        : place === "SCOTLAND"
          ? "Land and Buildings Transaction Tax"
          : "Land Transaction Tax",
  movingCosts: "Moving costs",
  sale: "Money from selling a home",
  councilTax: "Council tax",
  energy: "Energy",
  childBenefit: "Child Benefit",
  childSupport: "Money for children",
  childcare: "Childcare",
  childCosts: "One-off costs",
  extraMoney: "Extra money",
  newWork: "New work",
  selfAssessmentTax: "Self Assessment tax",
  lineName: ({ name, category }) => (name.trim() || categoryLabel(category)).slice(0, 120),
};

export const PLAN_USE = {
  use: "Use in my budget",
  useName: (what: string) => `Use in my budget: ${what}`,
  used: "Saved to your budget and taken out of the plan.",
  alreadyUsed: "This change has already left the plan. Nothing was saved.",
  saveFirst: "Save the plan first. Then you can use this change in your budget.",
  earlierFirst: "Use the earlier change to this line first, so the amounts match your plan.",
  gone: "This line is no longer in your budget",
  outside: "This line does not run in those months, so nothing changes.",
  remove: "This line would never count. Delete it on Budget.",
  newTiming:
    "This line is paid in set months, so your budget needs more than one line for this change. Set those up on Budget and then remove the change here.",
  elsewhere: {
    take_home: "Your take-home pay comes from Income. Change it there.",
    housing: "Your housing payment is kept with your home details. Change it there.",
    savings: "This amount comes from your savings account. Change it there.",
    debt: "This amount comes from the account it pays. Change it there.",
  },
  goTo: {
    take_home: "Go to Income",
    housing: "Go to your home details",
    savings: "Go to the account",
    debt: "Go to the account",
  },
} as const;

const FREQUENCY: Readonly<Record<string, string>> = {
  monthly: "a month",
  weekly: "a week",
  annual: "a year",
};

const between = (from: string, to: string | null): string => {
  if (to === null) {
    return `from ${month(from)}`;
  }
  return to === from ? `in ${month(from)}` : `from ${month(from)} to ${month(to)}`;
};

/** A change in one line: "Rent: £950 a month from June 2027". */
export function planChangeWords(change: PlanChange): string {
  if (change.kind === "add") {
    const { name, amount, frequency, startMonth, endMonth } = change;
    const once = frequency === "monthly" && startMonth === endMonth;
    const often = once ? "" : ` ${FREQUENCY[frequency]}`;
    return `${name}: ${poundsAndPence(amount)}${often} ${between(startMonth, endMonth)}`;
  }
  const when = between(change.fromMonth, change.toMonth);
  if (change.kind === "stop") {
    return change.toMonth === null
      ? `${change.lineName}: stops ${when}`
      : `${change.lineName}: paused ${when}`;
  }
  const { to } = change;
  if ("percent" in to) {
    return `${change.lineName}: ${Math.abs(to.percent)}% ${to.percent > 0 ? "more" : "less"} ${when}`;
  }
  return `${change.lineName}: ${poundsAndPence(to.amount)} ${FREQUENCY[to.frequency]} ${when}`;
}
