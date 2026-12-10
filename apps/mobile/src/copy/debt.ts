/**
 * The Debt screen's words (E12 S11, plan 9.10c), copied from web's Debt page so both apps say the
 * same: `DebtContainer`, `DebtSummary`, `DebtAccountsList` and `PayExtraTool`. Web's
 * `debtCopyParity.test.tsx` pins each one to web's own. Where a web link opens a page the app does
 * not have, the words say "on the website" after web's own.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: an
 * amount owed is shown as a positive figure, and nothing grades the figures or the person (advice
 * policy R1, no finance shaming). The figures come from the engine; these functions only put them
 * into words.
 */
import type { DebtType, PayExtraOutcome } from "@flump/finance-engine/debt";
import { ASSUMED_PROMO_REVERT_APR_PCT, formatPayoffDuration } from "@flump/finance-engine/debt";
import { formatCurrency } from "@flump/format";

/** Whole pounds, as web's `formatCurrency`: "£1,960". */
const pounds = (value: number) => formatCurrency(value);

const plural = (n: number, one: string, many: string) => (n === 1 ? one : many);

/** Web's `PageHeader` on the Debt page. */
export const DEBT = {
  title: "Cards and loans",
  description: "What you owe, and an estimate of when it would be paid off at minimum payments.",
  addDebt: "Add a debt",
  /** Read out while the figures load. Mobile only. */
  loading: "Loading your debts",
  /** When the page's reads fail. Mobile only. */
  loadErrorHeading: "We could not show your debts",
} as const;

/** Web's empty state. */
export const DEBT_EMPTY = {
  title: "No debts added",
  description:
    "Add a credit card or loan to see when it would be paid off at your minimum payments.",
} as const;

/**
 * Web's sentence under "No debts added" when a current account is below zero: Home counts it in
 * "What you owe", so the page says where that figure comes from.
 */
export function overdrawnCurrentSentence(count: number, amount: number): string {
  return count === 1
    ? `Your current account is ${pounds(amount)} below zero. That is counted in "What you owe" on Home.`
    : `Your current accounts are ${pounds(amount)} below zero in total. That is counted in "What you owe" on Home.`;
}

/** Web's `DebtSummary`: the hero and the strip of two. */
export const SUMMARY = {
  total: "Total you owe",
  debtFree: "Debt-free date",
  estimate: "Estimate",
  notPaidOff: "Not paid off",
  estimateExplain:
    "Worked out from your saved balances, APRs and minimum payments. It assumes no new borrowing and that rates stay the same, apart from a 0% deal ending.",
  paying: "Paying each month",
  payingExplain: "The minimum payments saved on your debts, added up.",
  payingExplainEstimated:
    "The minimum payments saved on your debts, added up. Where none is saved, an estimate is used.",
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

/** Web's quiet line when the rate after a 0% deal is the engine's assumption (24.9%). */
export const PROMO_REVERT_ASSUMED_LINE = `After a 0% deal ends we assume ${new Intl.NumberFormat(
  "en-GB",
  { maximumFractionDigits: 2 },
).format(ASSUMED_PROMO_REVERT_APR_PCT)}% APR, as no rate for after the deal is saved.`;

/**
 * Web's `DebtAccountsList`. The sentence differs on purpose: the whole row is the edit link on
 * mobile, with no Edit control to select (coordinator, 3 Dec 2026; CROSS-PLATFORM, deviation C4).
 */
export const LIST = {
  title: "Your debts",
  description: "Select a debt to see or change its rate and minimum payment.",
  rateNotAdded: "Rate not added",
  showAll: "Show all debts",
  hideRest: "Hide the rest",
} as const;

/** Web's `TYPE_LABELS`; any other type reads "Other", as web's. */
const TYPE_LABELS: Partial<Record<DebtType, string>> = {
  credit_card: "Credit card",
  loan: "Personal loan",
  overdraft: "Overdraft",
  bnpl: "Buy now, pay later",
  car_finance: "Car finance or HP",
  other: "Other",
};

const debtTypeLabel = (type: DebtType | undefined): string =>
  (type && TYPE_LABELS[type]) || "Other";

/** "1 Jan 2027" for a stored ISO date, read in UTC as web's `formatPromoDate`. */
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

/** A row's detail line, as web's: the type, then "Rate not added", the limit and the 0% date. */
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
      ? `Limit ${pounds(debt.creditLimitGbp)}`
      : null,
    debt.promoAprExpiryDate ? `0% until ${promoDate(debt.promoAprExpiryDate)}` : null,
  ]
    .filter(Boolean)
    .join(" · ");
}

/** "Edit Credit card": the row's name for a screen reader, as web's edit button. */
export const editDebt = (name: string) => `Edit ${name}`;

/**
 * An overdrawn current account's row after the debts, as web's: "Current account below zero", then
 * "Overdraft limit £500" when a limit is set. Read-only: the row opens the account.
 */
export function overdrawnRowDetail(limit: number | null): string {
  return ["Current account below zero", limit !== null ? `Overdraft limit ${pounds(limit)}` : null]
    .filter(Boolean)
    .join(" · ");
}

/** "View Everyday": an overdrawn row's name for a screen reader, as web's link. */
export const viewAccount = (name: string) => `View ${name}`;

/** Web's `ScenarioZone` on the Debt page. */
export const ZONE = {
  title: "Estimate a change",
  /** Web's zone `intro`: the invitation under the heading, open or closed. */
  intro:
    "Thinking about paying more towards your debts each month? See how it would change your debt-free date.",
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

/** Web's `PayExtraTool`, with a typed amount in place of the slider. */
export const PAY_EXTRA = {
  extra: "Extra payment each month",
  extraInfo: "On top of your minimum payments.",
  /** Web links to its Budget page; the app has the Budget tab. */
  setUpBudget: "Set up your budget to see what you have left over each month",
  order: "Payoff order",
  sameResult: "Both orders give the same result for your debts.",
  withExtra: "With the extra payment",
  atMinimum: "At minimum payments",
  /**
   * Web's "Move the slider to see what changes": the app has a typed amount in place of the slider
   * (coordinator, S11), so the prompt names that. Mobile only.
   */
  emptyPrompt: "Type an amount to see what changes",
  notPaidOff: "Not paid off in this estimate",
  paidOffIn: "Paid off in",
  debtFree: "Debt-free",
  sameDate: "The same debt-free date",
  interestWithExtra: "Interest over the next 12 months, with the extra payment",
  interestAtMinimum: "Interest over the next 12 months, at minimum payments",
  summaryNotPaid: "Illustration: at these payments your debts are not paid off.",
  chartTitle: "How your debt comes down",
  tableCaption: "Debt remaining every 12 months and at the end",
  month: "Month",
  debtRemaining: "Debt remaining",
  minimumOnly: "Minimum payments only",
  notPaidOffCell: "Not paid off",
} as const;

/** Web's two orders: the same fields and verbs for both (R1). */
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

/** "Use the £312 left over". */
export const leftOverLabel = (amount: number) => `Use the ${pounds(amount)} left over`;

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

/** The chart's summary, which the app shows under the table since it draws no chart. */
export const payExtraSummary = (months: number, interest: number, orderLabel: string) =>
  `Illustration: paid off in ${formatPayoffDuration(months)}, ${pounds(interest)} interest, paying the ${orderLabel.toLowerCase()}.`;

/** Both links open in the app; `calculatorsOnWebsite` is kept while web's `debtCopyParity` pins it. */
export const DEBT_LINKS = {
  /** The app's overpay or save calculator (S14 device check). */
  compare: "Compare paying off early with saving",
  calculators: "UK debt calculators",
  calculatorsOnWebsite: "UK debt calculators on the website",
} as const;
