import type {
  HaveChildField,
  PlanBalance,
  PlanChange,
  PlanCover,
  PlanDraftField,
  PlanDraftWords,
  PlanStarter,
} from "@flump/finance-engine/plans";
import { formatCurrency, formatMonthYear } from "@flump/format";

/** Whole pounds: "£2,107". */
const pounds = (value: number) => formatCurrency(value);
const pence = (value: number) => formatCurrency(value, undefined, { fractionDigits: 2 });
const month = (value: string) => formatMonthYear(`${value}-01`, { month: "long" });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

export const PLAN_A_CHANGE = {
  title: "Plan a change",
  intro: "Try a change to your budget and see the next two years beside your own figures.",
  unchanged: "Your budget stays as it is.",
  newPlan: "New plan",
  yourPlans: "Your plans",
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
  illustration: "Illustration",
  estimate: "Estimate",
  yours: "Your figures",
  bothSides: "Your figures beside this plan",
  withPlan: "With this plan",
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
  incomeStopped: "Some or all of your money in stops.",
  costUp: "It costs a new amount or a percentage more.",
  haveChild: "Changes to pay, money for children and any cost you type in.",
  moveHome: "The costs of the move and what you would pay each month after it.",
  addLine: "Money in or out that is not in your budget.",
  changeLine: "A new amount from a month you pick.",
  stopLine: "It stops for good or until a month you pick.",
};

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

/** "New hours or a new job". */
export const PLAN_NEW_PAY = {
  by: "What would you type in?",
  hours: "New hours",
  salary: "New pay before tax",
  hoursNow: "Hours a week now",
  hoursNew: "New hours a week",
  salaryAmount: "New pay before tax a year",
  now: "Now",
  next: "New pay",
  /** The first column of the working. */
  aMonth: "Each month",
  /** The working, the same lines for both sides. */
  working: "How this is worked out",
  payBeforeTax: "Pay before tax",
  incomeTax: "Income Tax",
  nationalInsurance: "National Insurance",
  pension: "Pension",
  studentLoan: "Student loan",
  takeHome: "Take-home pay",
  assumes:
    "This uses the pay details saved on your Income page. It covers a full tax year. Your first few payslips can differ if your pay changes part way through a tax year.",
  /** The advice policy fixes this line: the same words in the same place for everyone. */
  retirement: {
    link: "Retirement page",
    before: "The ",
    after: " can show lower pay from an age you choose.",
  },
} as const;

/** "Moving home". */
export const PLAN_MOVE_HOME = {
  month: "Month you would move",
  way: "Would you rent or buy?",
  rentWay: "Rent",
  buyWay: "Buy",
  lines: "Which lines stop?",
  rent: "New rent each month",
  deposit: "Deposit",
  price: "Price of the home",
  tax: "Tax on buying the home",
  taxLine: (name: string, tax: number) => `Estimated ${name}: ${pounds(tax)}`,
  payBy: "Mortgage payment",
  payByPayment: "I know the payment",
  payByRate: "Work it out from a rate",
  payment: "Payment each month",
  rate: "Interest rate",
  years: "Number of years",
  noLoan: "The deposit covers the whole price, so there is no mortgage payment.",
  worked: (loan: number, payment: number) =>
    `A mortgage of ${pounds(loan)} would be ${pounds(payment)} a month.`,
  /** The advice policy fixes this notice beside a payment worked out from a rate. */
  workedNotice:
    "This payment is worked out from the figures you typed. It is for a repayment mortgage at the same rate for every year. Flump does not check what a lender would offer.",
  costs: "Other one-off costs",
  costsHint: "Removals and legal fees are examples.",
  sale: "Money from selling a home",
  councilTax: "New council tax each month",
  energy: "New energy bill each month",
  upFront: (total: number) => `Paid in the month you move: ${pounds(total)}`,
  upFrontHint: "This adds up the deposit, the tax on buying and the other one-off costs.",
} as const;

/** "Having a child". The advice policy fixes every notice here, and which figure it sits beside. */
export const PLAN_HAVE_CHILD = {
  /** Beside the whole form, before anything is typed. */
  keeps: "A saved plan keeps only the lines this form makes and nothing else you type here.",
  whose: "Whose pay would change?",
  whoseMine: "Mine",
  whoseSecond: "The second parent's",
  whoseBoth: "Both",
  whoseNeither: "Neither",
  mine: "Your pay",
  second: "The second parent's pay",
  line: { mine: "Which pay is yours?", second: "Which pay is the second parent's?" },
  noSecondLine:
    "A plan changes pay that is in your budget. Add the second parent's pay to Budget first if you share one.",
  salary: "Pay before tax a year",
  type: "Type of leave",
  chooseType: "Choose a type of leave",
  weeksOff: "Weeks off",
  weeksHint: (most: number) => `This can be up to ${count(most, "week")}.`,
  employer: {
    mine: "My employer pays more than the statutory amount",
    second: "The second parent's employer pays more than the statutory amount",
  },
  typedPay: "Take-home pay each month",
  /** Take-home cannot be worked out for every month, so it is typed. */
  beforeTax:
    "Flump cannot work out take-home pay for every month of this leave. Type the take-home pay you expect.",
  onePerBirth:
    "For one birth or adoption only one parent gets maternity or adoption leave and pay.",
  perParent: "Statutory pay is per parent and is the same for one child or more.",
  joined: "Months close in amount are joined at their average so the plan fits 20 changes.",
  full: "A plan holds up to 20 changes and this one needs more.",
  secondAssumes:
    "The second parent's take-home pay assumes your tax region and a normal tax code and no pension or student loan.",
  benefit: "Would you count Child Benefit?",
  yes: "Yes",
  no: "No",
  children: "Children this plan adds",
  counted: "Children you already get Child Benefit for",
  countedHint: "Type 0 if there are none.",
  benefitFrom: "First month with Child Benefit",
  benefitLine: (amount: number, from: string) =>
    `Estimated Child Benefit: ${pence(amount)} a month from ${month(from)}`,
  beforeCharge:
    "Child Benefit is shown before the High Income Child Benefit Charge and a plan does not take that charge off.",
  monthlyShare: "This is a twelfth of a year. Child Benefit is usually paid every 4 weeks.",
  announced: (taxYear: string) =>
    `The rates from April ${taxYear.slice(0, 4)} are announced and are not yet law.`,
  latestRates: (taxYear: string) =>
    `Later rates are not published yet, so the ${taxYear} rates are used.`,
  support: "Money for children each month",
  supportHint: "Type any amount you expect. Flump does not work it out or check it.",
  supportFrom: "First month you would get it",
  childcare: "Childcare each month",
  childcareHint: "Type what you would pay after any help with the cost.",
  childcareFrom: "First month of childcare",
  childcareTo: "Last month of childcare",
  childcareLink: "Childcare cost calculator",
  costs: "Other one-off costs",
  costsHint: "A pram and a cot are examples.",
  costsMonth: "Month you would pay these",
  newTab: "(opens in a new tab)",
} as const;

const PAY_PROBLEM = {
  Salary: "Enter the pay before tax.",
  Type: "Pick a type of leave.",
  From: "Pick a month in the next two years.",
  Weeks: "Enter a whole number of weeks that is not more than the most shown.",
  Allowance: "Enter the weekly allowance.",
  Weeks1: "Enter a whole number of weeks.",
  Percent1: "Enter a percentage from 0 to 100.",
  Weeks2: "Enter a whole number of weeks.",
  Percent2: "Enter a percentage from 0 to 100.",
  Amount: "Enter an amount.",
  To: "Pick a month in the next two years that is not before the first month.",
} as const;

const HAVE_CHILD_PROBLEM: Readonly<Record<HaveChildField, string>> = {
  childNothing: "Add at least one change to pay, money for children or a cost.",
  whose: "Pick whose pay would change.",
  mineLine: "Pick a line from your budget.",
  mineSalary: PAY_PROBLEM.Salary,
  mineType: PAY_PROBLEM.Type,
  mineFrom: PAY_PROBLEM.From,
  mineWeeks: PAY_PROBLEM.Weeks,
  mineAllowance: PAY_PROBLEM.Allowance,
  mineWeeks1: PAY_PROBLEM.Weeks1,
  minePercent1: PAY_PROBLEM.Percent1,
  mineWeeks2: PAY_PROBLEM.Weeks2,
  minePercent2: PAY_PROBLEM.Percent2,
  mineAmount: PAY_PROBLEM.Amount,
  mineTo: PAY_PROBLEM.To,
  secondLine: "Pick a line that is not already picked for your pay.",
  secondSalary: PAY_PROBLEM.Salary,
  secondType: PAY_PROBLEM.Type,
  secondFrom: PAY_PROBLEM.From,
  secondWeeks: PAY_PROBLEM.Weeks,
  secondAllowance: PAY_PROBLEM.Allowance,
  secondWeeks1: PAY_PROBLEM.Weeks1,
  secondPercent1: PAY_PROBLEM.Percent1,
  secondWeeks2: PAY_PROBLEM.Weeks2,
  secondPercent2: PAY_PROBLEM.Percent2,
  secondAmount: PAY_PROBLEM.Amount,
  secondTo: PAY_PROBLEM.To,
  benefit: "Answer the Child Benefit question.",
  children: "Enter a whole number that is 1 or more.",
  counted: "Enter a whole number. Both numbers together can be up to 12.",
  support: "Enter an amount, or leave it empty.",
  benefitFrom: "Pick a month in the next two years.",
  childcare: "Enter an amount, or leave it empty.",
  childcareFrom: "Pick a month in the next two years.",
  childcareTo: "Pick a month in the next two years that is not before the first month.",
  childCosts: "Enter an amount, or leave it empty.",
  costsMonth: "Pick a month in the next two years.",
};

export const PLAN_FORM_PROBLEM: Readonly<Record<PlanDraftField, string>> = {
  ...HAVE_CHILD_PROBLEM,
  name: "Enter a name.",
  line: "Pick a line from your budget.",
  way: "Pick how you would pay.",
  amount: "Enter an amount.",
  monthly: "Enter the monthly amount.",
  payments: "Enter a whole number of payments that is 1 or more.",
  value: "Enter an amount or percentage above 0.",
  newPayBy: "Pick new hours or new pay before tax.",
  hoursNow: "Enter your hours a week now.",
  hoursNew: "Enter the new hours a week.",
  salary: "Enter the new pay before tax.",
  homeWay: "Pick rent or buy.",
  rent: "Enter the new rent.",
  deposit: "Enter a deposit that is not more than the price. It can be 0.",
  price: "Enter the price.",
  place: "Pick where the home is.",
  firstTime: "Answer the first-time buyer question.",
  tax: "Enter an amount, or leave it empty.",
  payBy: "Pick how to enter the mortgage payment.",
  payment: "Enter the monthly payment.",
  rate: "Enter a rate from 0% to 30%.",
  years: "Enter a whole number of years from 1 to 50.",
  costs: "Enter an amount, or leave it empty.",
  sale: "Enter an amount, or leave it empty.",
  councilTax: "Enter an amount, or leave it empty.",
  energy: "Enter an amount, or leave it empty.",
  from: "Pick a month in the next two years.",
  to: "Pick a month in the next two years that is not before the first month.",
};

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
    return `${name}: ${pounds(amount)}${often} ${between(startMonth, endMonth)}`;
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
  return `${change.lineName}: ${pounds(to.amount)} ${FREQUENCY[to.frequency]} ${when}`;
}
