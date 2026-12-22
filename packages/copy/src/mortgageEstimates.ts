/**
 * The Mortgage estimates page's words, read by web's `/app/mortgage-estimates`
 * (`MortgageEstimatesContainer`, `HousingRoomSummary`, `LoanFromPaymentTool`, `IncomeMultipleTool`,
 * `RateChangeTool`'s new-loan fields and `StampDutyEstimate`) and the phone's screen, so one edit here
 * changes both. The rest of the rate change tool's words are in `mortgage.ts`. Words only one app
 * shows say "Web." or "Phone." on their line.
 *
 * Web sends people to Profile for their salary, where the phone names Income (ruling 3), so those
 * lines are kept apart.
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: the
 * figures say what is left and what a loan could be, never what a person can afford or should
 * borrow, and renting is a plain fact beside the figure. The figures come from the engine; these
 * functions only put them into words.
 */

import type { EstimateDepositRow, EstimateSpan } from "@flump/finance-engine/mortgage-estimates";
import { estimateSpanText } from "@flump/finance-engine/mortgage-estimates";
import { formatCurrency } from "@flump/format";

/** Whole pounds: "£2,000". */
const pounds = (value: number) => formatCurrency(value);

/** Rates and multiples: up to 2 decimals, en-GB ("4.25", "4.5"). */
const UP_TO_TWO = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const upToTwo = (value: number) => UP_TO_TWO.format(value);

/** The page header. */
export const ESTIMATES = {
  title: "Mortgage estimates",
  description:
    "Estimates of a loan size and monthly payment, from your figures and the assumptions you set.",
  /** Read out while the figures load. Phone. */
  loading: "Loading your mortgage estimates",
  /** When the page's reads fail. Phone. */
  loadErrorHeading: "We could not show your mortgage estimates",
  /** Shown with a saved mortgage balance and rate: it opens Mortgage's rate change. */
  rateChangeLink: "See what a rate change would do to your mortgage",
} as const;

/** The hero and strip of three. */
export const SAVED = {
  hero: "Left each month before housing",
  heroExplain:
    "Your take-home pay, less your essentials and debt payments. Housing is not counted.",
  /** Phone, where salary is saved on Income. */
  heroEmptyPrompt:
    "Add your salary in Income and your essentials in Budget to see what your figures leave.",
  /** Web, where salary is saved in Profile. */
  heroEmptyPromptProfile:
    "Add your salary in Profile and your essentials in Budget to see what your figures leave.",
  takeHome: "Take-home pay",
  essentials: "Essentials without housing",
  debts: "Debt payments",
} as const;

/** "Your details". */
export const DETAILS = {
  title: "Your details",
  /** Phone. */
  missing:
    "Add your salary in Income and your essentials in Budget to see what your figures leave each month before housing.",
  /** Web. */
  missingProfile:
    "Add your salary in Profile and your essentials in Budget to see what your figures leave each month before housing.",
  /** Phone. */
  openPay: "Open Income",
  /** Web. */
  openProfile: "Open Profile",
  openBudget: "Open Budget",
  subtitle:
    "Choose whether to subtract your planned savings or other spending from the figure above.",
  savings: "Subtract planned savings",
  otherSpending: "Subtract other spending",
  rent: "Current rent",
  mortgage: "Current mortgage payment",
  housing: "Current housing payment",
} as const;

/** "£300 a month", beside each switch. */
export const aMonth = (amount: number) => `${pounds(amount)} a month`;

/** The current housing payment: "£1,250 a month", with " (estimate)" where the engine says so. */
export const housingFactValue = (monthly: number, estimated: boolean) =>
  `${aMonth(monthly)}${estimated ? " (estimate)" : ""}`;

/** The what-if zone and its tools. */
export const ZONE = {
  title: "Estimate a mortgage",
  /** The invitation under the heading, open or closed. */
  intro: "See an estimate of the loan size from a monthly payment or from your income.",
  tools: "Mortgage estimate tools",
  fromPayment: "From a monthly payment",
  fromIncome: "From income",
  /** Phone. */
  rateChange: "If rates change",
  /** Phone. Web builds the same lead from `DELTA_PANEL_COPY.unverifiedBadge` in `@repo/ui`. */
  unverifiedLead: "Unverified estimate.",
} as const;

/** "From a monthly payment". */
export const PAYMENT = {
  result: "Estimated loan for this payment",
  promptPayment: "Enter a monthly payment to see an estimated loan.",
  promptAbove90: "No default rate above 90% loan to value. Enter an interest rate.",
  promptRateOrDeposit: "Enter an interest rate or add a deposit to see an estimated loan.",
  payment: "Monthly payment",
  rate: "Interest rate",
  term: "Term in years",
  /** The term field's unit. */
  termUnit: "years",
  above90: "No default rate above 90% loan to value. Enter an interest rate.",
  oneRate: "Assumption: one rate for the whole term.",
} as const;

/** The rate's helper with the default band in use. */
export const bandHelper = (low: number, high: number, month: string) =>
  `Using ${upToTwo(low)}% to ${upToTwo(high)}%. Assumption: rates seen in ${month} for this loan to value. You can change it.`;

/** Under the rate when the band's table is more than six months old. */
export const staleNotice = (month: string) =>
  `These rates are from ${month}, more than six months ago. You can type a current rate.`;

/** Under the estimated loan. */
export const paymentNote = (termYears: number) =>
  `Repayment mortgage over ${upToTwo(termYears)} years, one rate for the whole term, no fees.`;

/** The deposit drawer, the same in both tools. */
export const DEPOSIT = {
  drawer: "Deposit and buying costs",
  deposit: "Deposit",
  buyingCosts: "Other buying costs",
  buyingCostsHint:
    "Taken off your deposit, with any stamp duty estimate, before working out property price and loan to value.",
} as const;

/** "~£180,000" or "~£180,000 to ~£203,000", in whole pounds. */
export const spanText = (span: EstimateSpan) => estimateSpanText(span, pounds);

/** The row under a loan figure: "With a £40,000 deposit". */
export const depositLabel = (depositGbp: number) => `With a ${pounds(depositGbp)} deposit`;

/** Its value: "Property price ~£220,000, loan to value 82%", or a range of each. */
export const depositValue = (row: EstimateDepositRow) =>
  row.loanToValuePct.kind === "one"
    ? `Property price ${spanText(row.propertyPrice)}, loan to value ${row.loanToValuePct.value}%`
    : `Property price ${spanText(row.propertyPrice)}, loan to value ${row.loanToValuePct.low}% to ${row.loanToValuePct.high}%`;

/** "From income". */
export const INCOME = {
  result: "Estimated borrowing range",
  prompt: "Enter yearly income to see an estimated borrowing range.",
  primary: "Yearly income before tax",
  second: "Another person's yearly income",
  multiples: "Multiple of yearly income",
  low: "Lower multiple of yearly income",
  high: "Upper multiple of yearly income",
  hint: "Assumption: 4 to 4.5 times yearly income. Lenders set their own limits and checks. You can change these.",
} as const;

/** Under the borrowing range. */
export const incomeNote = (incomeGbp: number, low: number, high: number) =>
  `Based on ${pounds(incomeGbp)} yearly income at ${upToTwo(low)} to ${upToTwo(high)} times income.`;

/** Phone. The result read out once the inputs settle: its label and its figure. */
export const resultAnnouncement = (label: string, figure: string) => `${label}, ${figure}`;

/**
 * The rate change tool's new-loan fields. The rest of the tool's words are the Mortgage page's
 * (`RATE_CHANGE` and the comparison lines in `mortgage.ts`).
 */
export const RATE_NEW_LOAN = {
  loan: "Loan amount",
  rate: "Interest rate",
} as const;

/** The stamp duty estimate. */
export const STAMP_DUTY = {
  drawer: "Stamp duty estimate",
  basis:
    "Worked out on the property price in your estimate above, and taken off your deposit with other buying costs.",
  price: "Property price",
  place: "Where is the property?",
  englandNi: "England or Northern Ireland",
  scotland: "Scotland",
  wales: "Wales",
  firstTimeBuyer: "Are all the buyers first-time buyers, buying this as their main home?",
  firstTimeBuyerHint: "A first-time buyer has never owned a home, in the UK or anywhere else.",
  yes: "Yes",
  no: "No",
  promptPrice: "Enter a property price to see an estimate.",
  promptPlace: "Choose where the property is to see an estimate.",
  promptRate:
    "No default rate fits once the tax comes off your deposit. Enter an interest rate to see an estimate.",
  promptFirstTimeBuyer: "Answer the first-time buyer question to see an estimate.",
  shortLow:
    "Your deposit, less other buying costs, does not cover this, so no property price is shown.",
  shortHigh:
    "At the higher estimate, your deposit, less other buying costs, does not cover this, so no property price is shown.",
  notIncluded:
    "This is for a main home where no buyer owns another home. Higher rates for additional homes and for buyers who are not UK residents are not included.",
} as const;

/** "Estimated stamp duty", or the tax's own name in Scotland and Wales (the engine's label). */
export const stampDutyLabel = (taxLabel: string) => `Estimated ${taxLabel}`;

/** The two dates under the figure, each already in the engine's long en-GB form. */
export const stampDutyDates = (ratesEffectiveFrom: string, sourcesCheckedOn: string) =>
  `Rates in effect from ${ratesEffectiveFrom}. Sources checked on ${sourcesCheckedOn}.`;

/** Read out once the figure settles. */
export const stampDutyAnnouncement = (label: string, figure: string) =>
  `Illustration: ${label} ${figure}`;
