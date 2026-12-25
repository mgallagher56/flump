import { formatCurrency, formatMonthYear } from "@flump/format";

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
