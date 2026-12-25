import type {
  HaveChildField,
  PlanDraftField,
  PlanStarterDraft,
  SelfEmployedEstimate,
  SelfEmployedField,
  SelfEmployedNotes,
} from "@flump/finance-engine/plans";
import { formatCurrency, formatMonthYear } from "@flump/format";
import { PLAN_A_CHANGE } from "./planAChange.js";

const pounds = (value: number) => formatCurrency(value);
const pence = (value: number) => formatCurrency(value, undefined, { fractionDigits: 2 });
const month = (value: string) => formatMonthYear(`${value}-01`, { month: "long" });
const count = (n: number, one: string) => `${n} ${one}${n === 1 ? "" : "s"}`;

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

/** "Going self-employed". The advice policy fixes every notice here. */
export const PLAN_SELF_EMPLOYED = {
  /** Beside the whole form, before anything is typed. */
  keeps: "A saved plan keeps only the lines this form makes and nothing else you type here.",
  month: "First month of the new work",
  lines: "Which pay stops?",
  linesHint: "Leave these empty if no pay stops.",
  by: "What do you expect to be left after costs?",
  same: "The same each month",
  months: "A different amount each month",
  profit: "Left after costs each month",
  profitHint: "Type the amount before tax.",
  profitMonths: "Left after costs in each month",
  profitMonthsHint: "Type the amounts before tax. An empty month counts as nothing.",
  profitAfter: "Left after costs each month after those",
  profitAfterHint: "Type 0 if there is none.",
  jobFirst: (from: string | null) =>
    from === null
      ? "Pay before tax from jobs in the tax year you start"
      : `Pay before tax from jobs in the ${taxYearOf(from)} tax year`,
  jobFirstHint: "Count the whole tax year and any job that stops. Type 0 if there is none.",
  taxTaken: "Tax already taken from that pay",
  taxTakenHint: "A P45 shows this. Leave it empty to use an estimate.",
  jobLater: "Pay before tax from jobs in each later tax year",
  jobLaterHint: "Type 0 if there is none.",
  working: "How the tax is worked out",
  aYear: "Tax year",
  row: {
    profit: "Left after costs",
    jobPay: "Pay from jobs",
    incomeTax: "Income Tax",
    nationalInsurance: "National Insurance on what is left after costs",
    takenFromPay: "Tax taken from job pay",
    tax: "Estimated tax to pay",
    setAside: "To set aside each month",
  },
  setAsideNote: "The amount to set aside is for you to see here. The plan does not save it.",
  leaves: "When the tax leaves",
  payment: (amount: number, when: string) => `${pounds(amount)} in ${month(when)}`,
  noPayment: "No tax leaves in the months this plan shows.",
  after: (amount: number, when: string) =>
    `This plan stops before ${pounds(amount)} is due in ${month(when)}. That payment is not in the plan.`,
  overpaid: (amount: number, when: string) =>
    `By ${month(when)} the payments already made come to ${pounds(amount)} more than the tax. The plan does not show this as money in.`,
  leftOut:
    "Student loan repayments are left out. Other income and other tax charges are left out too.",
  assumptions: "What this estimate assumes",
  onAccount: (from: number) =>
    `HMRC usually asks for payments on account when the bill is ${pounds(from)} or more. It does not when more than 80% of your tax for the year is taken from job pay.`,
  assumes: [
    "A tax year is counted from April to March.",
    "Income Tax is worked out on job pay and what is left after costs together. The tax taken from job pay is then taken off.",
    "Each of the two payments on account is half the bill. They count towards the next bill.",
    "If you leave the tax already taken empty, it is worked out as if the pay was spread over the whole year.",
    "Pension contributions and losses are left out.",
  ],
} as const;

function taxYearOf(value: string): string {
  const start = Number(value.slice(0, 4)) - (Number(value.slice(5, 7)) < 4 ? 1 : 0);
  return `${start}/${String((start + 1) % 100).padStart(2, "0")}`;
}

/** Whose rates the estimate uses, shown in view beside it. */
export const selfEmployedRates = (notes: SelfEmployedNotes | null): Array<string> =>
  notes === null
    ? []
    : [
        `Every year uses the ${notes.taxYear} rates.`,
        ...(notes.announced
          ? [`The ${notes.taxYear} rates are announced and are not yet law.`]
          : []),
        ...(notes.region === null ? [] : [notes.region]),
      ];

/** What the tax estimate rests on, the same for everyone. */
export const selfEmployedAssumptions = (notes: SelfEmployedNotes | null): Array<string> =>
  notes === null
    ? []
    : [PLAN_SELF_EMPLOYED.onAccount(notes.onAccountFrom), ...PLAN_SELF_EMPLOYED.assumes];

/** When the tax leaves, one sentence each. */
export const selfEmployedPayments = ({
  payments,
  firstAfter,
  overpaid,
}: SelfEmployedEstimate): { paid: Array<string>; notes: Array<string> } => {
  const COPY = PLAN_SELF_EMPLOYED;
  return {
    paid: payments.map(({ amount, month: when }) => COPY.payment(amount, when)),
    notes: [
      ...(payments.length === 0 ? [COPY.noPayment] : []),
      ...(overpaid ? [COPY.overpaid(overpaid.amount, overpaid.month)] : []),
      ...(firstAfter ? [COPY.after(firstAfter.amount, firstAfter.month)] : []),
    ],
  };
};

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

/** What to say when a finished form does not fit. Some forms make many changes at once. */
export const planFullWords = (starter: PlanStarterDraft["starter"]): string =>
  starter === "haveChild" || starter === "selfEmployed" || starter === "nextYear"
    ? PLAN_HAVE_CHILD.full
    : PLAN_A_CHANGE.full;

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

const PROFIT_MONTH = "Enter an amount, or leave it empty.";

const SELF_EMPLOYED_PROBLEM: Readonly<Record<Exclude<SelfEmployedField, "from">, string>> = {
  taxRates: "Flump cannot work out this tax yet, so this change cannot be added.",
  profitBy: "Pick how to enter what is left after costs.",
  profit: "Enter an amount above 0.",
  profitMonths: "Enter an amount above 0 for at least one month.",
  profitMonth1: PROFIT_MONTH,
  profitMonth2: PROFIT_MONTH,
  profitMonth3: PROFIT_MONTH,
  profitMonth4: PROFIT_MONTH,
  profitMonth5: PROFIT_MONTH,
  profitMonth6: PROFIT_MONTH,
  profitMonth7: PROFIT_MONTH,
  profitMonth8: PROFIT_MONTH,
  profitMonth9: PROFIT_MONTH,
  profitMonth10: PROFIT_MONTH,
  profitMonth11: PROFIT_MONTH,
  profitMonth12: PROFIT_MONTH,
  profitAfter: "Enter an amount. It can be 0.",
  jobFirst: "Enter the pay before tax. It can be 0.",
  taxTaken: PROFIT_MONTH,
  jobLater: "Enter the pay before tax. It can be 0.",
};

export const PLAN_FORM_PROBLEM: Readonly<Record<PlanDraftField, string>> = {
  nextYear: "Finish the answers marked above.",
  nextYearNothing: "Change at least one thing for next year.",
  ...HAVE_CHILD_PROBLEM,
  ...SELF_EMPLOYED_PROBLEM,
  name: PLAN_A_CHANGE.nameProblem,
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
