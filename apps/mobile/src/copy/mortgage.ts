/**
 * The Mortgage screen's words (E12 S11, plan 9.10c), copied from web's Mortgage page so both apps
 * say the same: `MortgageContainer`, `MortgageAlerts`, `MortgageSummary`, `HomeEquityLine`,
 * `OverpaymentSimulator`, `RateChangeTool`, `MortgageScenarioInputs`, `MortgageTracker` and the
 * edit dialog's account choice. Web's `mortgageCopyParity.test.tsx` pins each one to web's own.
 * Where a web link opens a page the app does not have, the words say "on the website".
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only: the
 * fixed rate line states when it ends with no alarm, and a renter's screen assumes nothing (advice
 * policy R1). The figures come from the engine; these functions only put them into words.
 */

import { getUkCalendarDate } from "@flump/finance-engine/check-in";
import { formatDuration, formatRate, formatYearsLeft } from "@flump/finance-engine/mortgage";
import type {
  FixedRateEndFact,
  MortgageLastUpdated,
  MortgagePartialFigure,
} from "@flump/finance-engine/mortgage";
import { formatCurrency } from "@flump/format";

/** Whole pounds, as web's `formatCurrency`: "£186,000". */
const pounds = (value: number) => formatCurrency(value);

/** Web's "balance, interest rate and years left". */
const formatList = (items: ReadonlyArray<string>): string =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** Up to 2 decimals, en-GB: the rate in sentences ("4.25"). */
const RATE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const rateNumber = (rate: number) => RATE.format(rate);

/** Loan to value as web's `Num`: 60%, 38.7%, to the engine's fraction digits. */
export const ltvPercent = (percent: number, fractionDigits: number) =>
  `${new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(percent)}%`;

/** Web's `PageHeader` and tabs. */
export const MORTGAGE = {
  title: "Your mortgage",
  description: "What you owe on your mortgage, what it costs each month and when the term ends.",
  estimates: "Mortgage estimates",
  propertyType: "Property type",
  residential: "Residential",
  btl: "Buy to let",
  /** The edit dialog's account choice, above the hero with two or more of a kind. */
  account: "Mortgage account",
  accountFallback: "Mortgage",
  /** Read out while the figures load. Mobile only. */
  loading: "Loading your mortgage",
  /** When the page's reads fail. Mobile only. */
  loadErrorHeading: "We could not show your mortgage",
} as const;

/** The account choice's option: "Residential mortgage (£186,000)". */
export const accountOption = (name: string | null | undefined, balance: number) =>
  `${name ?? MORTGAGE.accountFallback} (${pounds(balance)})`;

/** Web's three empty wordings: buy to let, nothing on record, or a mortgage with no account. */
type EmptyWords = {
  title: string;
  description: string;
  action: string;
};

export function emptyWords(kind: "btl" | "none" | "noAccount"): EmptyWords {
  if (kind === "btl") {
    return {
      title: "No buy to let mortgage added",
      description:
        "If a property you let has a mortgage, add it to see its payment and loan to value here.",
      action: "Add a buy to let mortgage",
    };
  }
  if (kind === "none") {
    return {
      title: "No mortgage added",
      description: "If you have a mortgage, add it to see your payment and when the term ends.",
      action: "Add a mortgage",
    };
  }
  return {
    title: "No mortgage account added",
    description:
      "Your details say you have a mortgage, but no mortgage account has been added. Add one to see your figures here.",
    action: "Add mortgage account",
  };
}

/** Web's figure labels, in the partial state and the strip. */
export const FIGURES = {
  balance: "Remaining balance",
  payment: "Monthly payment",
  rate: "Interest rate",
  yearsLeft: "Years left",
  ltv: "Loan to value",
  estimate: "Estimate",
  paymentExplainBtl: "Worked out from your balance and interest rate.",
  paymentExplain: "Worked out from your balance, interest rate and years left.",
  ltvExplainBtl: "Your buy to let mortgage balance divided by the property value you saved.",
  ltvExplain: "Your mortgage balance divided by the home value you saved.",
  editDetails: "Edit your details",
  addPropertyValue: "Add the property value",
  addHomeValue: "Add your home's value",
  ambiguousHome:
    "You have more than one property on Accounts, so we cannot tell which is your home.",
  ambiguousRental:
    "You have more than one rental property on Accounts, so we cannot tell which this mortgage is on.",
  heroEmptyPrompt: "Add your remaining balance to see it here.",
  addBalance: "Add your balance",
  jointBalance: "Whole loan, held jointly",
  savedFigures: "Your saved mortgage figures",
} as const;

/** The partial state's label for one of its plain figures. */
export function partialLabel(kind: MortgagePartialFigure["kind"]): string {
  if (kind === "balance") {
    return FIGURES.balance;
  }
  if (kind === "payment") {
    return FIGURES.payment;
  }
  if (kind === "rate") {
    return FIGURES.rate;
  }
  return FIGURES.yearsLeft;
}

/** The partial state's one prompt, naming what is missing. */
export function partialPrompt(isBtl: boolean, missing: ReadonlyArray<string>): string {
  return isBtl
    ? `Add your buy to let mortgage ${formatList(missing)} to see your monthly payment and what overpaying would change`
    : `Add your ${formatList(missing)} to see when the term ends and what overpaying would change`;
}

export const ADD_DETAILS = "Add mortgage details";

/** Web's `MortgageAlerts`: the stored fact, then what a fixed rate ending means, no alarm. */
export const FIXED_RATE = {
  after: "After a fixed rate ends, the rate your lender charges can change.",
  model: "Model a rate change",
} as const;

/**
 * Web's buy to let overview on the website: the link offline or when the tax records do not load,
 * since its yields read them and they are never kept for offline reading (S13, S22 PR D).
 */
export const BTL_PROPERTIES_ON_WEBSITE = "Your buy to let properties on the website";

/** Web's `BtlOverview`: the properties the person lets, each with its gross yield (S22 PR D). */
export const BTL_OVERVIEW = {
  title: "Your buy to let properties",
  description: "The properties you let, as saved on Accounts.",
  manage: "Edit on Accounts",
  /** With no rental property saved: adds it on the buy to let mortgage's own form. */
  add: "Add the property you let",
  none: "No rental property saved yet",
  listLabel: "Rental properties",
  prompt: "Add rent in Self Assessment, linked to a property, to see that property's yield.",
} as const;

/** "1 property", "2 properties". */
export const btlPropertyCount = (count: number) =>
  `${count} ${count === 1 ? "property" : "properties"}`;

/** One decimal place, en-GB, as web's `yieldFormat`. */
const YIELD = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** "Gross yield 6.0%": the engine's figure in words. */
export const grossYieldLine = (yieldPct: number) => `Gross yield ${YIELD.format(yieldPct)}%`;

/** Web's `MortgageSummary`: "Your details". */
export const DETAILS = {
  title: "Your details",
  description: "The saved details behind your mortgage figures.",
  edit: "Edit",
  saved: "Saved",
  type: "Type",
  account: "Mortgage account",
  noneLinked: "None linked",
  repaymentType: "Repayment type",
  repayment: "Repayment",
  interestOnly: "Interest-only",
  yearsLeft: "Years left",
  equity: "Your equity",
} as const;

/** "Saved. Last updated November 2026", or "Saved". */
export function savedLine(lastUpdated: MortgageLastUpdated | null): string {
  if (!lastUpdated) {
    return DETAILS.saved;
  }
  // A day is read in London, then written from its own date in UTC so it never shifts.
  const [year = Number.NaN, month = Number.NaN, day = Number.NaN] =
    lastUpdated.kind === "day"
      ? getUkCalendarDate(new Date(lastUpdated.iso)).split("-").map(Number)
      : [lastUpdated.year, lastUpdated.month, 1];
  const options: Intl.DateTimeFormatOptions =
    lastUpdated.kind === "day"
      ? { day: "numeric", month: "long", year: "numeric" }
      : { month: "long", year: "numeric" };
  const when = new Date(Date.UTC(year, month - 1, day)).toLocaleDateString("en-GB", {
    timeZone: "UTC",
    ...options,
  });
  return `${DETAILS.saved}. Last updated ${when}`;
}

const SHARE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const shareOf = (share: number | null | undefined): number =>
  typeof share === "number" && Number.isFinite(share) ? share : 100;

/** Web's `equityShareSubline`: one share when both match, a general line when they differ. */
export function equityShareSubline(
  homeSharePercent: number | null | undefined,
  mortgageSharePercent: number | null | undefined,
  hasMortgage: boolean,
): string | null {
  const home = shareOf(homeSharePercent);
  const mortgage = hasMortgage ? shareOf(mortgageSharePercent) : home;
  if (home === mortgage) {
    return home < 100 ? `At your ${SHARE.format(home)}% share` : null;
  }
  return "At your share of the home and of the mortgage";
}

/** Web's mortgage `ScenarioZone`. */
export const ZONE = {
  title: "Estimate a change",
  /** Web's zone `intro`: the invitation under the heading, open or closed. */
  intro:
    "Fixed rate ending, or thinking about overpaying? See how a new rate or an overpayment would change your mortgage.",
  show: "Show estimate: overpay or a new rate",
  tools: "Mortgage change tools",
  overpay: "Overpay",
  rateChange: "Rate change",
  /** Web's third tool: the app's own "Mortgage overpayment or ISA" calculator since S14. */
  overpayOrSave: "Overpay or save",
  /** Unused since S14 opened the tool in the app; kept while web's mortgage parity test pins it. */
  overpayOrSaveOnWebsite: "Overpay or save on the website",
  startingFigures: "Starting figures",
} as const;

/** "Monthly payment £1,250, including £100 extra a month". */
export function zoneAnnouncement(withOverpayment: number, overpayment: number): string {
  return `Monthly payment ${pounds(withOverpayment)}${
    overpayment > 0 ? `, including ${pounds(overpayment)} extra a month` : ""
  }`;
}

export const zoneSummaryModified = (announcement: string) => `Your illustration: ${announcement}.`;

export const zoneSummarySaved = (loan: number, rate: number, termYears: number) =>
  `Starting from your mortgage of ${pounds(loan)} at ${rateNumber(rate)}% with ${formatYearsLeft(termYears)} left.`;

/** Web's `MortgageScenarioInputs`, typed in place of sliders. */
export const STARTING = {
  hint: "Illustration only",
  info: "Try a different balance, rate or term. This only changes the illustration. To change what is saved, edit your details.",
  balance: "Balance to try",
  rate: "Rate to try",
  years: "Years left to try",
  months: "Months",
  edited: "Changed from your saved figure",
} as const;

/** Web's `OverpaymentSimulator`, with a typed amount in place of the slider. */
export const OVERPAY = {
  extra: "Extra each month",
  limitsTerm: "Overpayment limits",
  limitsLabel: "About overpayment limits",
  ercNote:
    "Many fixed-rate deals allow overpayments of up to 10% of the balance a year with no charge. Above that, an early repayment charge (ERC) may apply. Your lender's terms set out the limit.",
  /**
   * Web's "Move the slider to see what changes": the app has a typed amount in place of the slider
   * (coordinator, S11), so the prompt names that. Mobile only.
   */
  emptyPrompt: "Type an amount to see what changes",
  soonerBy: "Paid off sooner by",
  lessAtEnd: "Less to repay at the end of the term",
  samePayoff: "The same payoff date",
  paymentWithExtra: "Monthly payment with the extra",
  interestPaymentWithExtra: "Interest payment with the extra",
  chartTitle: "Mortgage balance by year",
  year: "Year",
  balanceOwed: "Balance owed",
  noOverpayment: "Balance owed, no overpayment",
  withOverpayment: "Balance owed, with overpayment",
} as const;

/** Web's `overpayEmptyPrompt`: names only the figures still missing. */
export function overpayEmptyPrompt(
  loanAmount: number,
  interestRate: number,
  remainingTerm: number,
): string {
  const missing = [
    loanAmount > 0 ? null : "balance",
    interestRate > 0 ? null : "interest rate",
    remainingTerm > 0 ? null : "years left",
  ].filter((x): x is string => x !== null);
  if (missing.length === 0) {
    return "Check your starting figures to see what overpaying would change.";
  }
  if (missing.length === 1 && missing[0] === "years left") {
    return "Add the years left under Starting figures to see what overpaying would change.";
  }
  return `Add your ${formatList(missing)} to see what overpaying would change.`;
}

/** "£12,000 less", a term in years and months, or "The same payoff date". */
export function overpayOutcome(
  interestOnlyReduced: boolean,
  principalReduced: number,
  monthsSaved: number,
): string {
  if (interestOnlyReduced) {
    return `${pounds(principalReduced)} less`;
  }
  return monthsSaved > 0 ? formatDuration(monthsSaved) : OVERPAY.samePayoff;
}

/** The one assumption, stated with the result it qualifies. */
export const rateAssumption = (rate: number) =>
  `Assumes the rate stays at ${formatRate(rate)} for the whole term.`;

/** "Less interest in total (estimate): ~£12,300. Assumes the rate ..." `saved` is already rounded. */
export const overpayNote = (savedEstimate: number, rate: number) =>
  `Less interest in total (estimate): ~${pounds(savedEstimate)}. ${rateAssumption(rate)}`;

/** The chart's summary, shown under the table since the app draws no chart. */
export function overpaySummary(input: {
  overpayment: number;
  savedEstimate: number;
  interestSaved: number;
  monthsSaved: number;
  interestOnly: boolean;
  loanAmount: number;
  totalMonths: number;
}): string {
  if (input.overpayment > 0 && input.interestSaved > 0) {
    return `Illustration: overpaying ${pounds(input.overpayment)} a month means ~${pounds(input.savedEstimate)} less interest in total${
      input.monthsSaved > 0
        ? ` and the mortgage paid off ${formatDuration(input.monthsSaved)} sooner`
        : ""
    }.`;
  }
  return input.interestOnly
    ? `Illustration: the balance owed stays at ${pounds(input.loanAmount)} for the whole term.`
    : `Illustration: the mortgage is paid off over ${formatDuration(input.totalMonths)}.`;
}

/** The table's caption, as web's. */
export const overpayTableCaption = (hasOverpayment: boolean) =>
  hasOverpayment
    ? "Mortgage balance by year, no overpayment and with overpayment"
    : "Mortgage balance by year";

/** "June 2028" for a stored ISO date, read in UTC as web's `RateChangeTool`. */
function longMonthYear(iso: string): string | null {
  const match = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso);
  if (!match) {
    return null;
  }
  const date = new Date(Date.UTC(Number(match[1]), Number(match[2]) - 1, Number(match[3])));
  if (!Number.isFinite(date.getTime())) {
    return null;
  }
  return date.toLocaleDateString("en-GB", { month: "long", year: "numeric", timeZone: "UTC" });
}

/** Web's `RateChangeTool`, with a typed change in place of the slider. */
export const RATE_CHANGE = {
  delta: "Rate change, in percentage points",
  deltaHint: "Shows payments if rates rise or fall by this amount.",
  emptyPrompt:
    "Add a loan amount, interest rate and term to see how rate changes affect the payment.",
  monthlyPayment: "Monthly payment",
} as const;

/** "Starting from £186,000 at 4.5%, fixed until July 2028." */
export function rateChangeBasis(loan: number, rate: number, fixEnd: FixedRateEndFact | null) {
  const until = fixEnd && !fixEnd.ended ? longMonthYear(fixEnd.date) : null;
  return `Starting from ${pounds(loan)} at ${rateNumber(rate)}%${until ? `, fixed until ${until}` : ""}.`;
}

export const paymentAt = (rate: number) => `Payment at ${rateNumber(rate)}%`;

/** The note under the result: from the fix end's estimated balance, or over the term. */
export function rateChangeNote(input: {
  fixEndDate: string | null;
  balanceAtFixEnd: number | null;
  termYears: number | null;
  interestOnly: boolean;
}): string | undefined {
  const label = input.fixEndDate ? longMonthYear(input.fixEndDate) : null;
  if (label && input.balanceAtFixEnd !== null) {
    return `Starting from your estimated balance of ${pounds(input.balanceAtFixEnd)} when your fixed rate ends in ${label}.`;
  }
  if (input.termYears !== null && input.termYears > 0) {
    return `Over ${rateNumber(input.termYears)} years, ${input.interestOnly ? "interest-only" : "repayment"}.`;
  }
  return undefined;
}

const points = (delta: number) => (delta === 1 ? "point" : "points");

export const higherLabel = (rate: number, delta: number) =>
  `Payment at ${rateNumber(rate)}%, ${rateNumber(delta)} ${points(delta)} higher`;
export const lowerLabel = (rate: number, delta: number) =>
  `Payment at ${rateNumber(rate)}%, ${rateNumber(delta)} ${points(delta)} lower`;
export const higherValue = (payment: number, change: number) =>
  `${pounds(payment)} (+${pounds(change)})`;
export const lowerValue = (payment: number, change: number, same: boolean) =>
  `${pounds(payment)} (${same ? "£0" : `−${pounds(change)}`})`;

/** Web's `MortgageTracker`, behind "Show cost details". */
export const COST = {
  show: "Show cost details",
  totalInterest: "Total interest (estimate)",
  totalPaid: "Total to pay (estimate)",
  loanAtEnd: "Loan to repay at the end of the term",
  empty: "Add your balance, interest rate and years left to see what your mortgage costs.",
} as const;

const SHARE_OF_TOTAL = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});
export const interestShare = (percent: number) =>
  `${SHARE_OF_TOTAL.format(percent)}% of the total is interest`;
export const loanLegend = (interestOnly: boolean, loan: number) =>
  `${interestOnly ? "Loan to repay at the end" : "Loan repaid"}: ${pounds(loan)}`;
export const interestLegend = (interest: number) => `Interest: ${pounds(interest)}`;
