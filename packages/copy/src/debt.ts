/**
 * The Debt page's words, read by web's Debt page (`DebtContainer`, `DebtSummary`,
 * `DebtAccountsList`, `PayExtraTool`) and the phone's Debt screen, so one edit here changes both.
 * Words only one app shows say so on their line.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: an
 * amount owed is shown as a positive figure, and nothing grades the figures or the person (advice
 * policy R1, no finance shaming). The figures come from the engine; these functions only put them
 * into words.
 */
import type { DebtType, PayExtraOutcome } from "@flump/finance-engine/debt";
import {
  ASSUMED_PROMO_REVERT_APR_PCT,
  formatPayoffDuration,
  payoffGoalTitle,
} from "@flump/finance-engine/debt";
import { formatCurrency } from "@flump/format";

/** Whole pounds: "£1,960". */
const pounds = (value: number) => formatCurrency(value);

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** The page header. */
export const DEBT = {
  title: "Cards and loans",
  description: "See what you owe and an estimate of when it would be paid off at minimum payments.",
  addDebt: "Add a debt",
  /** Read out while the figures load. Mobile only. */
  loading: "Loading your debts",
  /** When the page's reads fail. Mobile only. */
  loadErrorHeading: "We could not show your debts",
} as const;

/** The empty state. */
export const DEBT_EMPTY = {
  title: "No debts added",
  description:
    "Add a credit card or loan to see when it would be paid off at your minimum payments.",
} as const;

/**
 * The sentence under "No debts added" when a current account is below zero: it lowers the net
 * worth on Home (web Home no longer shows "What you owe", 21 Dec 2026), so the page says where.
 */
export function overdrawnCurrentSentence(count: number, amount: number): string {
  return count === 1
    ? `Your current account is ${pounds(amount)} below zero. That is counted in your net worth on Home.`
    : `Your current accounts are ${pounds(amount)} below zero in total. That is counted in your net worth on Home.`;
}

/** The summary: the hero and the strip of two. */
export const SUMMARY = {
  total: "Cards and loans",
  debtFree: "Debt-free date",
  estimate: "Estimate",
  notPaidOff: "Not paid off",
  estimateExplain:
    "Worked out from your saved balances, APRs and minimum payments. It assumes no new borrowing and that rates stay the same, apart from a 0% deal ending.",
  paying: "Paying each month",
  payingExplain: "The total of the minimum payments saved on your debts.",
  payingExplainEstimated:
    "The total of the minimum payments saved on your debts. Where none is saved, an estimate is used.",
  addRate: "Add a rate",
} as const;

/** "Across 3 debts". */
export const acrossDebts = (count: number) => `Across ${count} ${plural(count, "debt", "debts")}`;

/** The strip's caption under "Paying each month". */
export const payingCaption = (estimated: boolean) =>
  `Minimum payments${estimated ? ", some are estimates" : ""}`;

/** The one prompt in place of the strip while a rate is missing. */
export function addRatePrompt(missing: number, debts: number): string {
  return missing === 1 && debts === 1
    ? "Add the rate for your debt to see your debt-free date"
    : `Add the rate for ${missing} ${plural(missing, "debt", "debts")} to see your debt-free date`;
}

/** The quiet line when the rate after a 0% deal is the engine's assumption (24.9%). */
export const PROMO_REVERT_ASSUMED_LINE = `After a 0% deal ends we assume ${new Intl.NumberFormat(
  "en-GB",
  { maximumFractionDigits: 2 },
).format(ASSUMED_PROMO_REVERT_APR_PCT)}% APR, as no rate for after the deal is saved.`;

/**
 * "Your debts". The whole row opens the debt: its form on the phone, its page on the web (owner,
 * 22 Dec 2026).
 */
export const LIST = {
  title: "Your debts",
  empty: "No debts added",
  rateNotAdded: "Rate not added",
  hideRest: "Hide the rest",
} as const;

/** "Show all 10 debts", under the first eight rows. Phone; web's list builds the same words. */
export const showAllDebts = (count: number) => `Show all ${count} debts`;

const SET_PAYOFF_MONTH = "Set a month to finish by";

/**
 * A row's link to the account page, where the month to have the debt paid off by is set: the words
 * on it, and its name for a screen reader, which says the debt too.
 */
export const payoffMonthLink = (name: string, payoffMonth?: string) =>
  payoffMonth
    ? { label: payoffGoalTitle(payoffMonth), spoken: `${name}: ${payoffGoalTitle(payoffMonth)}` }
    : { label: SET_PAYOFF_MONTH, spoken: `${SET_PAYOFF_MONTH} for ${name}` };

/** Each debt type's name; any other type reads "Other". */
const TYPE_LABELS: Partial<Record<DebtType, string>> = {
  credit_card: "Credit card",
  loan: "Loan",
  overdraft: "Overdraft",
  bnpl: "Buy now, pay later",
  car_finance: "Car finance or HP",
  other: "Other",
};

export const debtTypeLabel = (type: DebtType | undefined): string =>
  (type && TYPE_LABELS[type]) || "Other";

/** "1 Jan 2027" for a stored ISO date, read in UTC. */
function promoDate(iso: string): string {
  const parsed = new Date(`${iso}T00:00:00Z`);
  if (Number.isNaN(parsed.getTime())) {
    return iso;
  }
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }).format(parsed);
}

/** "Limit £3,000" on a card's row. */
export const creditLimitLabel = (limit: number) => `Limit ${pounds(limit)}`;

/** "0% until 1 Jan 2027" on a row with a 0% deal. */
export const promoUntil = (iso: string) => `0% until ${promoDate(iso)}`;

/** A row's detail line: the type, then "Rate not added", the limit and the 0% date. */
export function debtRowDetail(debt: {
  type?: DebtType;
  aprKnown?: boolean;
  creditLimitGbp?: number;
  promoAprExpiryDate?: string;
}): string {
  return [
    debtTypeLabel(debt.type),
    debt.aprKnown === false ? LIST.rateNotAdded : null,
    debt.creditLimitGbp !== undefined && debt.creditLimitGbp > 0
      ? creditLimitLabel(debt.creditLimitGbp)
      : null,
    debt.promoAprExpiryDate ? promoUntil(debt.promoAprExpiryDate) : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "Edit Credit card": the row's name for a screen reader. */
export const editDebt = (name: string) => `Edit ${name}`;

export const OVERDRAWN_ROW = "Current account below zero";

/** "Overdraft limit £500" on an overdrawn row with a limit set. */
export const overdraftLimitLabel = (limit: number) => `Overdraft limit ${pounds(limit)}`;

/**
 * An overdrawn current account's row after the debts: "Current account below zero", then
 * "Overdraft limit £500" when a limit is set. Read-only: the row opens the account.
 */
export function overdrawnRowDetail(limit: number | null): string {
  return [OVERDRAWN_ROW, limit !== null ? overdraftLimitLabel(limit) : null]
    .filter(Boolean)
    .join(" · ");
}

/** "View Everyday": an overdrawn row's name for a screen reader. */
export const viewAccount = (name: string) => `View ${name}`;

/** The what-if zone. */
export const ZONE = {
  title: "Estimate a change",
  /** The invitation under the heading, open or closed. */
  intro: "See how it would change your debt-free date.",
  show: "Show estimate: pay more each month",
  noBudgetLead:
    "We do not know what you have left over each month, so these results assume you can afford the extra payment you choose.",
  aprLead:
    "Some debts have no APR set, so the estimate uses 0% for them and the real dates may be later.",
  updateDetails: "Update your details",
} as const;

/** The notice's lead: what the budget and the missing rates leave out, or nothing. */
export function zoneNoticeLead(noBudget: boolean, aprUnknown: boolean): string | undefined {
  return (
    [noBudget ? ZONE.noBudgetLead : "", aprUnknown ? ZONE.aprLead : ""].filter(Boolean).join(" ") ||
    undefined
  );
}

/** "debt-free by January 2030, total interest £1,234": announced, and in the summary. */
export const debtHeadline = (date: string, interest: number) =>
  `debt-free by ${date}, total interest ${pounds(interest)}`;

export const zoneSummaryModified = (extra: number, headline: string) =>
  `Your illustration: ${pounds(extra)} extra a month, ${headline}.`;

export const zoneSummarySaved = (total: number, minimums: number) =>
  `Starting from your debts of ${pounds(total)} and minimum payments of ${pounds(minimums)} a month.`;

/** "Pay extra each month": a slider on web, a typed amount on the phone. */
export const PAY_EXTRA = {
  /** The tool's name for its controls. */
  controlsLabel: "Pay extra each month",
  /** The tool's name for its result. */
  contentLabel: "Your result",
  extra: "Extra payment each month",
  extraInfo: "On top of your minimum payments.",
  /** A link to the Budget page. */
  setUpBudget: "Set up your budget to see what you have left over each month",
  order: "Payoff order",
  sameResult: "Both orders give the same result for your debts.",
  withExtra: "With the extra payment",
  atMinimum: "At minimum payments",
  /**
   * The phone has a typed amount in place of web's slider (coordinator, S11), so its prompt names
   * that. Phone.
   */
  emptyPrompt: "Type an amount to see what changes",
  /** Web. */
  emptyPromptSlider: "Move the slider to see what changes",
  /** The chart's marker where the debts are paid off. Web. */
  paidOffMarker: "Paid off",
  notPaidOff: "Not paid off in this estimate",
  paidOffIn: "Paid off in",
  debtFree: "Debt-free",
  sameDate: "The same debt-free date",
  interestWithExtra: "Interest over the next 12 months with the extra payment",
  interestAtMinimum: "Interest over the next 12 months at minimum payments",
  summaryNotPaid: "Illustration: at these payments your debts are not paid off.",
  chartTitle: "How your debt comes down",
  tableCaption: "Debt remaining every 12 months and at the end",
  month: "Month",
  debtRemaining: "Debt remaining",
  minimumOnly: "Minimum payments only",
  notPaidOffCell: "Not paid off",
} as const;

/** The two payoff orders: the same fields and verbs for both (R1). */
export const ORDERS = [
  {
    value: "snowball",
    label: "Smallest balance first",
    hint: "Pays the debt with the smallest balance first.",
  },
  {
    value: "avalanche",
    label: "Highest rate first",
    hint: "Pays the debt with the highest APR first.",
  },
] as const;

/** "Try £312 a month": the button that sets the extra payment to what the budget leaves over. */
export const leftOverLabel = (amount: number) => `Try ${pounds(amount)} a month`;

/** The result's figure for the engine's outcome, with its lead-in. */
type PayExtraFigure = { leadIn?: string; figure: string };

export function payExtraFigure(outcome: PayExtraOutcome): PayExtraFigure {
  switch (outcome.kind) {
    case "not-paid-off":
      return { figure: PAY_EXTRA.notPaidOff };
    case "paid-off-in":
      return { leadIn: PAY_EXTRA.paidOffIn, figure: formatPayoffDuration(outcome.months) };
    case "sooner":
      return {
        leadIn: PAY_EXTRA.debtFree,
        figure: `${formatPayoffDuration(outcome.months)} sooner`,
      };
    case "same":
      return { figure: PAY_EXTRA.sameDate };
  }
}

/** "Interest compared with minimum payments only: £658 less." */
export const interestCompared = (less: number) =>
  `Interest compared with minimum payments only: ${less > 0 ? `${pounds(less)} less` : "no change"}.`;

/** The chart's summary, for screen readers on web; the phone shows it under the table, as it draws no chart. */
export const payExtraSummary = (months: number, interest: number, orderLabel: string) =>
  `Illustration: paid off in ${formatPayoffDuration(months)}, ${pounds(interest)} interest, paying the ${orderLabel.toLowerCase()}.`;

/** The link under the what-if zone. */
export const DEBT_LINKS = {
  calculators: "UK debt calculators",
} as const;
