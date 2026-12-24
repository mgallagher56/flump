/**
 * The Savings page's words, read by web's Savings page (`SavingsContainer`, `SavingsSummaryCards`,
 * `SavingsAccountsList`, `SavingsForecast`, `DepositTimeline`), web's `RecordedReturn` and the
 * phone's Savings screen, so one edit here changes both. Words only one app shows say so on their
 * line.
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Facts only:
 * nothing grades the figures or the person (advice policy R1). Typed inputs are "ballpark figures";
 * what Flump works out is an "estimate". The figures come from the engine
 * (`@flump/finance-engine/savings`); these functions only put them into words.
 */
import { ACCOUNT_SUBTYPE_LABEL } from "@flump/finance-engine/account-form";
import type {
  DepositOutcome,
  GoalResult,
  RecordedReturnResult,
  SavingsProjection,
} from "@flump/finance-engine/savings";
import {
  formatEstimate as formatEstimateWith,
  formatSavingsDuration,
  formatSavingsRate,
  formatSavingsYears,
  MAX_PLAUSIBLE_MONTHLY_RETURN,
  MIN_RECORDED_RETURN_MONTHS,
  savingsZoneBasis,
  TODAYS_MONEY_INFLATION,
} from "@flump/finance-engine/savings";
import { formatCurrency, formatMonthYear } from "@flump/format";
import { BREATHING_ROOM_WORDS } from "./budgetShared.js";

/** Whole pounds: "£1,960". */
const pounds = (value: number) => formatCurrency(value);

/**
 * "~£206,000": a rounded long-range estimate (Rule B9), through the engine's `formatEstimate`, so a
 * negative one reads "−~£2,310".
 */
export const formatEstimate = (value: number) => formatEstimateWith(value, pounds);

/** The page header. */
export const SAVINGS = {
  title: "Your savings",
  /** Phone. */
  description: "Your balances, what you save each month and how it could grow.",
  /** Web, which also shows the history. */
  descriptionWithHistory: "Your balances, history, what you save each month and how it could grow.",
  addAccount: "Add account",
  /** Read out while the figures load. Phone. */
  loading: "Loading your savings",
  /** When the page's reads fail. Phone. */
  loadErrorHeading: "We could not show your savings",
} as const;

/** The empty state. */
export const SAVINGS_EMPTY = {
  title: "No savings accounts yet",
  description:
    "Add a savings account or investment to see your total, what you save each month and where it could get to.",
  addAccount: "Add an account",
} as const;

/** The summary: the hero, the strip of up to three and its one prompt. */
export const SUMMARY = {
  total: "Total savings",
  monthly: "Saved each month",
  interestEarned: "Interest earned over the next year",
  isa: "Paid into ISAs this tax year",
  isaNone: "None",
  /** An ISA was closed this tax year, so an estimate from the open ones would be too low. */
  isaNotKnown: "Not known",
  isaNotKnownCaption: "You closed an ISA this tax year",
  promptTitle: "Add what you save each month and your interest rates to see more here",
  promptDescription: "Select an account in the list below to add them.",
} as const;

/** "Across 3 savings and investment accounts". */
export const acrossAccounts = (count: number) =>
  `Across ${count === 1 ? "1 savings or investment account" : `${count} savings and investment accounts`}`;

/** The words that open Budget's section, after the breathing room line. */
export const BREATHING_ROOM_LINK = "See how long your money lasts";

/** "Breathing room: about 2 years 9 months." `phrase` is the engine's `breathingRoomPhrase`. */
export const breathingRoomLine = (phrase: string) => `${BREATHING_ROOM_WORDS.label}: ${phrase}.`;

/** "Your accounts". */
export const LIST = {
  title: "Your accounts",
  savings: "Savings",
  investment: "Investment",
  showAll: "Show all",
  showFewer: "Show fewer",
} as const;

/** The accounts marked as a child's money, listed apart from the person's own. */
export const CHILD_LIST = {
  title: "Children's savings",
  description: "Accounts marked as a child's money. They are not in your savings total.",
  total: "Total children's savings",
} as const;

/** "Edit Cash ISA": the name of the edit control. */
export const editAccount = (name: string) => `Edit ${name}`;

/** A row's kind: its subtype's label, else "Investment" or "Savings". */
export function savingsTypeLabel(account: {
  type?: string | null;
  accountSubtype?: string | null;
}): string {
  const subtype = account.accountSubtype
    ? (ACCOUNT_SUBTYPE_LABEL as Readonly<Record<string, string>>)[account.accountSubtype]
    : undefined;
  return subtype || (account.type === "Investment" ? LIST.investment : LIST.savings);
}

/** The estimated return from recorded balances, on an investment account's own page. */
export const RETURNS = {
  heading: "Estimated return from your recorded balances",
  notEnough: `Not enough history yet: this needs at least ${MIN_RECORDED_RETURN_MONTHS} months of balances in a row.`,
  unreliableLead: "Not enough reliable history.",
  assumesNothing: "Assumes nothing paid in, as no monthly contribution is set.",
} as const;

const percentOneDp = new Intl.NumberFormat("en-GB", {
  style: "percent",
  minimumFractionDigits: 1,
  maximumFractionDigits: 1,
});

/** A fraction as a percentage to 1 decimal place: 0.0412 is "4.1%", -0.05 is "-5.0%". */
export const formatReturn = (fraction: number): string => {
  const rounded = Math.round(fraction * 1000) / 1000;
  // No "-0.0%" for a tiny fall that rounds to nothing.
  return percentOneDp.format(rounded === 0 ? 0 : rounded);
};

/** "2025", or "2024 (5 months)" for a year with fewer than 12 months measured. */
export const yearLabel = (year: number, months: number): string =>
  months >= 12 ? String(year) : `${year} (${months} ${months === 1 ? "month" : "months"})`;

export const overallLabel = (months: number, annualised: boolean): string =>
  annualised ? "Overall, a year on average" : `Overall, over ${months} months`;

const monthYearLabel = (m: { year: number; month: number }) =>
  formatMonthYear(`${m.year}-${String(m.month).padStart(2, "0")}-01`, { month: "long" });

/** Why the recorded balances give no figure, in plain words: a fact and what to check. */
export function unreliableSentence(
  result: Extract<RecordedReturnResult, { status: "unreliable" }>,
): string {
  if (result.reason === "contribution-not-reflected") {
    return `${RETURNS.unreliableLead} The balances recorded do not show the ${pounds(result.monthlyContribution)} paid in each month. Check the monthly contribution on this account.`;
  }
  const bound = Math.round(MAX_PLAUSIBLE_MONTHLY_RETURN * 100);
  const span = result.month
    ? ` between ${monthYearLabel(result.month.from)} and ${monthYearLabel(result.month.to)}`
    : "";
  return `${RETURNS.unreliableLead} The balance changes by more than ${bound}% in one month${span}. Check the balances recorded for those months.`;
}

/** The line under the recorded figures: what is assumed paid in. */
export const assumesPaidIn = (monthly: number) =>
  monthly > 0
    ? `Assumes ${pounds(monthly)} paid in each month, your monthly contribution.`
    : RETURNS.assumesNothing;

/** The person's own "Estimated annual return", as typed to at most 2 places: "5%". */
export const assumedReturnLine = (percent: number) =>
  `The estimated annual return you set for this account is ${new Intl.NumberFormat("en-GB", {
    maximumFractionDigits: 2,
  }).format(percent)}%.`;

/** The what-if zone and its two tools. */
export const ZONE = {
  title: "How your savings could grow",
  /** Under the heading. */
  intro: "Change the figures here to see the difference. Nothing here is saved.",
  tools: "Ways to model your savings",
  forecast: "Balance over time",
  deposit: "Time to a target",
  estimates: "See mortgage estimates",
} as const;

/** What the estimate starts from, the engine's `savingsZoneBasis` in whole pounds. */
export const zoneBasis = (total: number, monthly: number | null) =>
  savingsZoneBasis(total, monthly, pounds);

/** "Balance over time". */
export const FORECAST = {
  prompt: "Add a monthly amount or an interest rate to see how your savings could grow.",
  monthly: "Monthly amount",
  /** Phone: a typed amount in place of web's slider, so the field says a guess will do. */
  monthlyHint: "A ballpark figure is fine.",
  rate: "Rate (AER)",
  /** Under the rate while the accounts have rates of their own to start from. */
  rateHint:
    "This starts at the average rate saved on your accounts, with bigger balances counting for more. It applies to your whole total, investments included.",
  years: "Years ahead",
  yearsSuffix: "years",
  options: "Goal and inflation options",
  todaysMoney: "Show in today's money",
  todaysMoneyTerm: "Today's money",
  todaysMoneyInfo: `Allows for ${TODAYS_MONEY_INFLATION}% a year inflation, as the retirement plan does.`,
  goal: "Your own goal",
  goalInfo: "See how long it could take to reach an amount.",
  goalReached: "Your starting amount is already above your goal.",
  paidIn: "You pay in",
  interest: "Interest",
  tableCaption: "Estimated savings balance by year",
  chartTitle: "Estimated savings balance",
  flatSummary: "In this estimate your balance stays the same.",
  /** Behind the result's info button. */
  explain:
    "Today's total savings, plus the monthly amount each month, with interest added monthly at the rate set here. In today's money, it allows for inflation too.",
} as const;

/** The result's label: "Estimated balance in 5 years". */
export const estimatedBalanceIn = (years: number) =>
  `Estimated balance in ${formatSavingsYears(years)}`;

/** The chart's end label: "In 5 years". */
export const inYears = (years: number) => `In ${formatSavingsYears(years)}`;

/** The chart's text alternative. */
export const forecastChartSummary = (todaysMoney: boolean) =>
  `Estimated balance each year${todaysMoney ? " in today's money" : ""}, with interest added monthly.`;

/** The one outcome line, for the zone's announcement: "~£25,400 in 5 years", or the prompt. */
export const forecastOutcomeText = (projection: SavingsProjection, years: number) =>
  projection.flat
    ? FORECAST.prompt
    : `${formatEstimate(projection.final)} in ${formatSavingsYears(years)}`;

/** The goal's sentence under the result, or null with no goal. */
export function goalSentence(goal: GoalResult | null, searchYears: number): string | null {
  if (goal === null) {
    return null;
  }
  if (goal.status === "reached") {
    return FORECAST.goalReached;
  }
  if (goal.status === "months") {
    return `Estimated time to reach your goal: ${formatSavingsDuration(goal.months)}`;
  }
  return `This estimate does not reach your goal within ${formatSavingsYears(searchYears)}.`;
}

/** "Time to a target". */
export const DEPOSIT = {
  empty: "Enter a target amount to see an estimate.",
  outcomeLabel: "Time to your target",
  /** Behind the result's info button. */
  explain:
    "How long your savings could take to reach the target, starting from today's total and adding the monthly saving. Interest is added each month at your accounts' average rate.",
  reached: "Your starting amount already meets this target.",
  notReachable: "With no monthly saving, this target is not reached in this estimate.",
  target: "Target amount",
  monthly: "Monthly saving",
  reachedBy: "Reached by",
} as const;

/** The one outcome line for the engine's outcome (also the zone's announcement). */
export function depositOutcomeText(outcome: DepositOutcome): string {
  if (outcome.kind === "empty") {
    return DEPOSIT.empty;
  }
  if (outcome.kind === "reached") {
    return DEPOSIT.reached;
  }
  if (outcome.kind === "not-reachable") {
    return DEPOSIT.notReachable;
  }
  if (outcome.kind === "not-within") {
    // A target past the engine's 50-year search (20 December 2026).
    return `This estimate does not reach your target within ${formatSavingsYears(outcome.years)}.`;
  }
  return `Estimated time to reach target: ${formatSavingsDuration(outcome.months)}`;
}

/** The result's sentence: "Still to save: £2,400.". */
export const stillToSave = (amount: number) => `Still to save: ${pounds(amount)}.`;

/** The rate the estimate uses, after `stillToSave` (copy guide 4.4). */
export const depositRateNote = (annualRate: number | null) =>
  annualRate !== null && annualRate > 0
    ? `Includes interest at ${formatSavingsRate(annualRate)} a year.`
    : "No interest is included, as no account has a rate.";

/** "Sep 2027", a three-letter month (copy guide 4.3). */
export const reachedByLabel = (month: { year: number; month: number }) =>
  formatMonthYear(`${month.year}-${String(month.month).padStart(2, "0")}-01`);
