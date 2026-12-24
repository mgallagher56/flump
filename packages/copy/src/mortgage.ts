/**
 * The Mortgage page's words, read by web's Mortgage page (`MortgageContainer` and the components in
 * `features/mortgage`) and the phone's Mortgage screen, so one edit here changes both. Words only one
 * app shows say "Web." or "Phone." on their line. Where a web link opens a page the phone app does
 * not have, the phone's words say "on the website".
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
import { HOME_EQUITY } from "./homeEquity.js";

/** Whole pounds: "£186,000". */
const pounds = (value: number) => formatCurrency(value);

/** "balance, interest rate and years left". */
const formatList = (items: ReadonlyArray<string>): string =>
  items.length <= 1 ? items.join("") : `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;

/** Up to 2 decimals, en-GB: the rate in sentences ("4.25"). */
const RATE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });
const rateNumber = (rate: number) => RATE.format(rate);

/** Phone. Loan to value: 60%, 38.7%, to the engine's fraction digits, as web's `Num` writes it. */
export const ltvPercent = (percent: number, fractionDigits: number) =>
  `${new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: fractionDigits,
    maximumFractionDigits: fractionDigits,
  }).format(percent)}%`;

/** The page header and tabs. */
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
  /** Read out while the figures load. Phone. */
  loading: "Loading your mortgage",
  /** When the page's reads fail. Phone. */
  loadErrorHeading: "We could not show your mortgage",
} as const;

/** The account choice's option: "Residential mortgage (£186,000)". */
export const accountOption = (name: string | null | undefined, balance: number) =>
  `${name ?? MORTGAGE.accountFallback} (${pounds(balance)})`;

/** The three empty wordings: buy to let, nothing on record, or a mortgage with no account. */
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

/**
 * How lenders use loan to value: one general fact, the same for everyone (wording approved by Marc,
 * 23 Dec 2026). It says nothing about which band the person is in or what they should do.
 */
const LTV_BANDS_NOTE =
  "Lenders often group mortgage rates into loan to value bands, and each lender sets its own.";

/** The open edit form's mortgage was removed, closed or changed kind somewhere else. */
export const FORM_CLOSED = {
  title: "We closed the form for this mortgage",
  description: "It was removed or changed somewhere else, so your changes were not saved.",
} as const;

/** The figure labels, in the partial state and the strip. */
export const FIGURES = {
  balance: "Remaining balance",
  payment: "Monthly payment",
  rate: "Interest rate",
  yearsLeft: "Years left",
  ltv: "Loan to value",
  estimate: "Estimate",
  paymentExplainBtl: "Worked out from your balance and interest rate.",
  paymentExplain: "Worked out from your balance, interest rate and years left.",
  ltvExplainBtl: `Your buy to let mortgage balance divided by the property value you saved. ${LTV_BANDS_NOTE}`,
  ltvExplain: `Your mortgage balance divided by the home value you saved. ${LTV_BANDS_NOTE}`,
  editDetails: "Edit your details",
  addPropertyValue: "Add the property value",
  addHomeValue: "Add your home's value",
  ambiguousHome:
    "You have more than one property on Accounts, so we cannot tell which is your home.",
  /** Opens the mortgage's own form, where the property it is on is chosen. */
  chooseHome: "Choose your home",
  chooseRental: "Choose the property",
  ambiguousRental:
    "You have more than one rental property on Accounts, so we cannot tell which this mortgage is on.",
  heroEmptyPrompt: "Add your remaining balance to see it here.",
  addBalance: "Add your balance",
  jointBalance: "Whole loan, held jointly",
  /** Beside a payment on a joint mortgage: Mortgage estimates shows the person's own share. */
  jointPayment: "Whole loan",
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

/** Beside the stored fixed rate fact, then what a fixed rate ending means, no alarm. */
export const FIXED_RATE = {
  after: "After a fixed rate ends, the rate your lender charges can change.",
  model: "Try a rate change",
} as const;

/**
 * Phone. The link to the buy to let overview on the website, shown offline or when the tax records do not load,
 * since its yields read them and they are never kept for offline reading (S13, S22 PR D).
 */
export const BTL_PROPERTIES_ON_WEBSITE = "Your buy to let properties on the website";

/** The buy to let overview: the properties the person lets, each with its gross yield (S22 PR D). */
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

/** One decimal place, en-GB. */
const YIELD = new Intl.NumberFormat("en-GB", {
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** "Gross yield 6.0%": the engine's figure in words. */
export const grossYieldLine = (yieldPct: number) => `Gross yield ${YIELD.format(yieldPct)}%`;

/** "Your details". */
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
  equity: HOME_EQUITY.label,
} as const;

/** The mortgage page's own edit form. Web shows each note behind an info tip, the phone as a hint. */
export const EDIT_MORTGAGE = {
  title: "Edit your mortgage details",
  titleBtl: "Edit your buy to let mortgage",
  savedOnAccount: "Saved on your mortgage account",
  months: "Months",
  fixedRateEnds: "Fixed rate end date (optional)",
  paymentNote: "The amount you pay your lender each month, without any overpayment",
  homeWorth: "What your home is worth",
  homeWorthNote: "Your own estimate. Saved as your home on Accounts.",
  propertyWorth: "What the property is worth",
  propertyWorthNote: "Your own estimate. Saved on the rental property on Accounts.",
  paymentEstimate: "Monthly payment (estimate)",
  save: "Save",
  cancel: "Cancel",
  /** The mortgage's figures were stored but the property's value was not. */
  homeValueNotSaved:
    "We saved your mortgage details but could not save your home value. Try again.",
} as const;

const SAVED_FIELDS = [
  ["repaymentType", "repayment type"],
  ["balance", "balance"],
  ["interestRate", "interest rate"],
  ["termMonths", "term"],
  ["fixedRateEndDate", "fixed rate end date"],
  ["monthlyContribution", "monthly payment"],
  ["linkedAccountId", "property"],
  ["homeValue", "home value"],
  ["propertyValue", "property value"],
] as const;

/**
 * "Saved balance and interest rate" after a save, or "No changes to save". `saved`: the fields by
 * their names on the account, and "homeValue" or "propertyValue".
 */
export function savedFieldsLine(saved: ReadonlyArray<string>): string {
  const names = SAVED_FIELDS.flatMap(([field, name]) => (saved.includes(field) ? [name] : []));
  return names.length > 0 ? `Saved ${formatList(names)}` : "No changes to save";
}

/** "Last updated 2 December 2026", from a date already written out. */
export const lastUpdatedWords = (when: string) => `Last updated ${when}`;

/** "Saved", with the last updated words after it when a date is known. */
export const savedWithDetail = (detail: string | null) =>
  detail ? `${DETAILS.saved}. ${detail}` : DETAILS.saved;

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
  return savedWithDetail(lastUpdatedWords(when));
}

const SHARE = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 });
const shareOf = (share: number | null | undefined): number =>
  typeof share === "number" && Number.isFinite(share) ? share : 100;

/** Under "Your equity": one share when both match, a general line when they differ. */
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

/** Under the Mortgage page's bar, whose amounts are the person's share: the page's others are not. */
export function equityBarShareNote(
  homeSharePercent: number | null | undefined,
  mortgageSharePercent: number | null | undefined,
): string | null {
  const share = equityShareSubline(homeSharePercent, mortgageSharePercent, true);
  if (!share) {
    return null;
  }
  return shareOf(mortgageSharePercent) < 100
    ? `${share}. The balance on the rest of this page is the whole mortgage.`
    : `${share}.`;
}

/** The what-if zone. */
export const ZONE = {
  title: "Estimate a change",
  /** The invitation under the heading, open or closed. */
  intro: "See how a new rate or an overpayment would change your mortgage.",
  show: "Show estimate: overpay or a new rate",
  tools: "Mortgage change tools",
  overpay: "Overpay",
  rateChange: "Rate change",
  /** The third tool: the phone opens its "Mortgage overpayment or ISA" calculator. */
  overpayOrSave: "Overpay or save",
  /**
   * Behind the `overpayBesidePension` area. Its other words are in mortgageBesidePension.ts, which
   * loads with the tool: the page's first load needs only this one.
   */
  besidePension: "Overpay beside a pension",
  startingFigures: "Starting figures",
} as const;

/** "Monthly payment £1,250, including £100 extra a month". */
export function zoneAnnouncement(withOverpayment: number, overpayment: number): string {
  return `Monthly payment ${pounds(withOverpayment)}${
    overpayment > 0 ? `, including ${pounds(overpayment)} extra a month` : ""
  }`;
}

export const zoneSummaryModified = (announcement: string) => `Your illustration: ${announcement}.`;

/** The closed what-if's line: the page shows each of these figures above it (UX S11, H5). */
export const ZONE_SUMMARY_SAVED = "Starting from your saved mortgage figures, shown above.";

export const zoneSummarySaved = (loan: number, rate: number, termYears: number) =>
  `Starting from your mortgage of ${pounds(loan)} at ${rateNumber(rate)}% with ${formatYearsLeft(termYears)} left.`;

/** "Starting figures": sliders on web, typed on the phone. */
export const STARTING = {
  hint: "Illustration only",
  info: "Try a different balance, rate or term. This only changes the illustration. To change what is saved, edit your details.",
  balance: "Balance to try",
  rate: "Rate to try",
  years: "Years left to try",
  months: "Months",
  edited: "Changed from your saved figure",
} as const;

/** Overpaying: a slider on web, a typed amount on the phone. */
export const OVERPAY = {
  extra: "Extra each month",
  limitsTerm: "Overpayment limits",
  limitsLabel: "About overpayment limits",
  ercNote:
    "Many fixed-rate deals allow overpayments of up to 10% of the balance a year with no charge. Above that, an early repayment charge (ERC) may apply. Your lender's terms set out the limit.",
  /** Web, where the amount is a slider. */
  emptyPromptSlider: "Move the slider to see what changes",
  /** Phone, where the amount is typed. */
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

/** The empty prompt: names only the figures still missing. */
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

/** In place of figures, where the first month's overpayment already clears the mortgage. */
export const OVERPAY_CLEARS =
  "This amount would pay off the mortgage within a month, so there is nothing to compare.";

/** What always holds of money overpaid, said beside every comparison of it. */
export const OVERPAID_MONEY = "Money overpaid on a mortgage usually cannot be taken back out.";

/** Why a comparison stops short of the years asked for. */
export const endsWithMortgageLine = (months: number) =>
  `Compared over ${formatDuration(months)}, up to when the overpaid mortgage would end.`;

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

/** The balance table's caption. */
export const overpayTableCaption = (hasOverpayment: boolean) =>
  hasOverpayment
    ? "Mortgage balance by year, no overpayment and with overpayment"
    : "Mortgage balance by year";

/** "June 2028" for a stored ISO date, read in UTC. */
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

/** The rate change tool: a slider on web, a typed change on the phone. */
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
  `${pounds(payment)} (${same ? pounds(0) : `−${pounds(change)}`})`;

/** What the saved mortgage costs over its term. */
export const COST = {
  title: "What your mortgage costs",
  description: "Estimates to the end of the term, if your rate stays the same.",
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

/**
 * The rate change tool's new-loan fields, beside the rest of its words
 * (`RATE_CHANGE` and the comparison lines above).
 */
export const RATE_NEW_LOAN = {
  loan: "Loan amount",
  rate: "Interest rate",
} as const;
