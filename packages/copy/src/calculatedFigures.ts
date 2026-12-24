/**
 * "Figures to check" on Self Assessment, read by the website and the phone: the interest estimates
 * worked out from the person's accounts, the record a confirmed one becomes, and a buy-to-let
 * mortgage's rate dates.
 */
import type {
  CalculatedInterestOffer,
  RateDatesOnly,
  RateDatesTarget,
  RatePeriodDraftProblem,
} from "@flump/finance-engine/self-assessment";
import { moneyFormat } from "@flump/format";

const rate = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

export const CALCULATED_FIGURES = {
  title: "Figures to check",
  description: "Worked out from your accounts. Check each one before you add it.",
  add: "Add this estimate as a record",
  /** After a savings figure at less than the whole account. */
  yourShare: "(your share)",
  /** Phone. The accounts' months could not be read. */
  loadError: "We could not work out figures from your accounts.",
} as const;

export const calculatedFigureLabel = (kind: CalculatedInterestOffer["kind"], taxYear: string) =>
  kind === "mortgage_interest"
    ? `Estimated mortgage interest for ${taxYear}`
    : `Estimated savings interest for ${taxYear}`;

export const calculatedFigureAmount = (offer: Pick<CalculatedInterestOffer, "amount">) =>
  moneyFormat(2).format(offer.amount);

/** Names the account after a button's words, for a screen reader. */
export const forAccount = (label: string, accountName: string) => `${label}: ${accountName}`;

/** What a mortgage's estimate rests on: its one rate, its dated rates, or both. */
function mortgageEstimateLine(offer: CalculatedInterestOffer): string {
  const check = "Check it against your lender's yearly statement.";
  const own = offer.accountRatePct === null ? null : `${rate.format(offer.accountRatePct)}%`;
  if (!offer.usesRatePeriods) {
    return `An estimate from this mortgage's monthly balances and its ${own ?? `${rate.format(offer.ratePct)}%`} rate. ${check}`;
  }
  if (offer.usesAccountRate && own !== null) {
    return `An estimate from this mortgage's monthly balances, the rates you set for each date range and its ${own} rate on other days. ${check}`;
  }
  return `An estimate from this mortgage's monthly balances and the rates you set for each date range. ${check}`;
}

/** What the estimate rests on, then its limits where it has some. */
export function calculatedFigureLines(offer: CalculatedInterestOffer): [string, ...Array<string>] {
  if (offer.kind === "savings_interest") {
    return [
      `An estimate from this account's monthly balances and its ${rate.format(offer.ratePct)}% rate. Interest paid once a year may count in a different tax year.`,
    ];
  }
  return [
    mortgageEstimateLine(offer),
    offer.usesRatePeriods || offer.closed
      ? "Only interest on borrowing for the let property counts towards this estimate."
      : "Only interest on borrowing for the let property counts towards this estimate. If the rate changed during the year, set the dates of each rate.",
  ];
}

/** Why a mortgage has rate dates to set but no estimate this year. */
export const rateDatesOnlyLine = (reason: RateDatesOnly["reason"], taxYear: string) =>
  reason === "recorded"
    ? `Mortgage interest for ${taxYear} is already recorded for this mortgage. Changing its rate dates does not change that record.`
    : `There is no interest estimate for ${taxYear} yet. It needs this mortgage's balance on Accounts and a rate for every day of the year.`;

export const rateDatesLabel = (target: Pick<RateDatesTarget, "ratePeriods">) =>
  target.ratePeriods.length > 0 ? "Edit rate dates" : "Set rate dates";

/**
 * The record a confirmed figure becomes: one yearly record dated the tax year's 6 April, linked to
 * the account it was worked out from.
 */
export function recordFromCalculatedFigure(offer: CalculatedInterestOffer, taxYear: string) {
  const mortgage = offer.kind === "mortgage_interest";
  return {
    name: `${offer.accountName} interest (estimate)`,
    source: mortgage ? ("rental" as const) : ("savings" as const),
    type: mortgage ? ("expense" as const) : ("income" as const),
    category: offer.kind,
    amount: offer.amount,
    date: `${taxYear.slice(0, 4)}-04-06`,
    frequency: "annual" as const,
    endDate: "",
    notes: "Estimated from monthly balances",
    accountId: offer.accountId,
  };
}

/** Why the typed rates cannot be saved. */
export const RATE_PERIOD_ERRORS: Record<RatePeriodDraftProblem, string> = {
  incomplete: "Fill in the rate and both dates for each rate, or remove it.",
  date: "Choose a real date for each start and end.",
  order: "Each rate's start date must be on or before its end date.",
  rate: "Each rate must be from 0% to 100%.",
  overlap: "Two rates cannot cover the same day. Change the dates so they do not overlap.",
};

export const RATE_DATES = {
  list: "Rates and their dates",
  add: "Add a rate",
  save: "Save rate dates",
  cancel: "Cancel",
  /** Phone. */
  saved: "Rate dates saved",
  /** Phone. */
  failed: "We could not save the rate dates. Nothing has changed. Try again.",
} as const;

export const rateDatesTitle = (accountName: string) => `Rate dates: ${accountName}`;
export const rateName = (n: number) => `Rate ${n}`;
export const rateFrom = (n: number) => `Rate ${n} from`;
export const rateUntil = (n: number) => `Rate ${n} until`;
export const removeRate = (n: number) => `Remove rate ${n}`;

/**
 * What to enter, and what the days no row covers use. The estimate counts whole calendar months,
 * April to March, so a mortgage with no rate of its own needs every day of them covered.
 */
export function rateDatesIntro(accountRatePct: number | null, taxYear: string): string {
  const firstYear = Number(taxYear.slice(0, 4));
  const otherDays =
    accountRatePct === null
      ? `This mortgage has no rate saved, so cover every day from 1 April ${firstYear} to 31 March ${firstYear + 1}.`
      : `On any other day, the estimate uses this mortgage's ${rate.format(accountRatePct)}% rate.`;
  return `Add each rate your lender charged and the first and last day it applied. ${otherDays}`;
}
