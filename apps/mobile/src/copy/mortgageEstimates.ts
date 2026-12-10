/**
 * The Mortgage estimates screen's words (E12 S22, plan 9.10h), copied from web's
 * `/app/mortgage-estimates` so both apps say the same: `MortgageEstimatesContainer`,
 * `HousingRoomSummary`, `LoanFromPaymentTool`, `IncomeMultipleTool`, `RateChangeTool` (its new-loan
 * mode's two fields; the rest of its words are S11's, in `mortgage.ts`) and `StampDutyEstimate`. Web's
 * `mortgageEstimatesCopyParity.test.tsx` pins each one to web's own.
 *
 * The one mobile-only wording (ruling 3): salary is saved on Pay in the app, so where web says
 * "Add your salary in Settings" and "Open Settings", the app says Pay and the button opens Pay
 * (parity log). The loading and error words are mobile only, as every screen's.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: the
 * figures say what is left and what a loan could be, never what a person can afford or should
 * borrow, and renting is a plain fact beside the figure. The figures come from the engine; these
 * functions only put them into words.
 */

import type { EstimateDepositRow, EstimateSpan } from "@flump/finance-engine/mortgage-estimates";
import { estimateSpanText } from "@flump/finance-engine/mortgage-estimates";
import { formatCurrency } from "@flump/format";

/** Whole pounds, as web's `formatCurrency`: "£2,000". */
const pounds = (value: number) => formatCurrency(value);

/** Web's rate and multiple formats: up to 2 decimals, en-GB ("4.25", "4.5"). */
const UP_TO_TWO = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const upToTwo = (value: number) => UP_TO_TWO.format(value);

/** Web's `PageHeader`. */
export const ESTIMATES = {
  title: "Mortgage estimates",
  description:
    "Estimates of a loan size and monthly payment, from your figures and the assumptions you set.",
  /** Read out while the figures load. Mobile only. */
  loading: "Loading your mortgage estimates",
  /** When the page's reads fail. Mobile only. */
  loadErrorHeading: "We could not show your mortgage estimates",
  /**
   * Web's link line in place of the former "If rates change" tab (collapsible sections spec,
   * choice F): shown with a saved mortgage balance and rate, it opens Mortgage's rate change.
   */
  rateChangeLink: "See what a rate change would do to your mortgage",
} as const;

/** Web's hero and strip of three. */
export const SAVED = {
  hero: "Left each month before housing",
  heroExplain:
    "Your take-home pay, less your essentials and debt payments. Housing is not counted.",
  /** Web's prompt, with Pay in place of Settings (ruling 3). */
  heroEmptyPrompt:
    "Add your salary in Pay and your essentials in Budget to see what your figures leave.",
  takeHome: "Take-home pay",
  essentials: "Essentials without housing",
  debts: "Debt payments",
} as const;

/** Web's `HousingRoomSummary`. */
export const DETAILS = {
  title: "Your details",
  /** Web's sentence, with Pay in place of Settings (ruling 3). */
  missing:
    "Add your salary in Pay and your essentials in Budget to see what your figures leave each month before housing.",
  /** Web's "Open Settings": on the phone, salary is saved on Pay (ruling 3). */
  openPay: "Open Pay",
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

/** Web's `ScenarioZone` and its tools. */
export const ZONE = {
  title: "Estimate a mortgage",
  /** Web's zone `intro`: the invitation under the heading, open or closed. */
  intro:
    "Thinking about buying a home or moving? See an estimate of the loan size from a monthly payment or from your income.",
  tools: "Mortgage estimate tools",
  fromPayment: "From a monthly payment",
  fromIncome: "From income",
  rateChange: "If rates change",
  /**
   * The zone's notice leads with web's `DELTA_PANEL_COPY.unverifiedBadge` and a full stop while a
   * tax figure shows (R6, copy guide 7.3).
   */
  unverifiedLead: "Unverified estimate.",
} as const;

/** Web's `LoanFromPaymentTool`. */
export const PAYMENT = {
  result: "Estimated loan for this payment",
  promptPayment: "Enter a monthly payment to see an estimated loan.",
  promptAbove90: "No default rate above 90% loan to value. Enter an interest rate.",
  promptRateOrDeposit: "Enter an interest rate or add a deposit to see an estimated loan.",
  payment: "Monthly payment",
  rate: "Interest rate",
  term: "Term in years",
  /** The term field's unit, as web's slider suffix. */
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

/** Web's deposit drawer, the same in both tools. */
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

/** Web's `IncomeMultipleTool`. */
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

/**
 * Mobile only: the result read out once the inputs settle, in web's words (the result's label and
 * its figure).
 */
export const resultAnnouncement = (label: string, figure: string) => `${label}, ${figure}`;

/**
 * Web's `RateChangeTool` in its new-loan mode: the loan and rate fields. The rest of the tool's
 * words are the Mortgage screen's (`RATE_CHANGE` and the comparison lines in `mortgage.ts`).
 */
export const RATE_NEW_LOAN = {
  loan: "Loan amount",
  rate: "Interest rate",
} as const;

/** Web's `StampDutyEstimate`. */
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

/** Read out once the figure settles, in web's words. */
export const stampDutyAnnouncement = (label: string, figure: string) =>
  `Illustration: ${label} ${figure}`;
