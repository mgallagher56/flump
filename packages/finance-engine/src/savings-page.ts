/**
 * The Savings page's sums and rules (E12 S12, moved from web's Savings page unchanged): which
 * accounts count and at what share, the strip of up to three saved figures, the zone's starting
 * line, the "Balance over time" forecast, "Time to a target" and the recorded returns. Web's page
 * and the mobile app's Savings screen both call these, so the two show the same figures from the
 * same call, each with its working.
 */

import { accountCategory } from "./account-category.js";
import { closedMonthOf } from "./closed-accounts.js";
import { monthsToTarget } from "./deposit-timeline.js";
import type { FigureWorking } from "./figure-working.js";
import { calculateMonthsToSavingsGoal, projectCompoundSavings } from "./forecast.js";
import {
  isAdultIsaAccount,
  selectIsaAllowanceDetails,
} from "./picture/selectors/isa-allowance-used.js";
import { selectSavingsTotals } from "./picture/selectors/savings-totals.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { calculateRealRate, DEFAULT_RETIREMENT_INFLATION_RATE } from "./real-rate.js";
import { estimateRecordedReturn } from "./recorded-return.js";
import type { RecordedBalance, RecordedReturnResult } from "./recorded-return.js";
import {
  balanceWeightedRate,
  estimateSavingsInterestNext12Months,
  totalMonthlySavingWithWorking,
} from "./savings-interest.js";
import type { SavingsInterestEstimate } from "./savings-interest.js";
import { getUkTaxYearContext } from "./uk-tax-year-calendar.js";
import type { UkTaxYearContext } from "./uk-tax-year-calendar.js";

// ---------------------------------------------------------------------------------------------
// Which accounts count

/** The stored account types the Savings page lists. */
export const isSavingsAccountType = (type: unknown): boolean =>
  type === "Saving" || type === "Investment";

/**
 * The person's own savings accounts, each balance at the person's share (`PortfolioSnapshot`), or the
 * stored balance when the snapshot has no row for it. A child's money is listed apart
 * (`childSavingsAccounts`).
 */
export function savingsPageAccounts<A extends RawAccount>(
  accounts: ReadonlyArray<A>,
  details: ReadonlyArray<RawAccountDetail>,
): Array<A & { balance: number }> {
  return accountsAtShare(accounts, details, (acc) => !isChildSavings(acc));
}

/** The savings and investment accounts marked as a child's money, each balance at the share. */
export function childSavingsAccounts<A extends RawAccount>(
  accounts: ReadonlyArray<A>,
  details: ReadonlyArray<RawAccountDetail>,
): Array<A & { balance: number }> {
  return accountsAtShare(accounts, details, isChildSavings);
}

const isChildSavings = (account: RawAccount): boolean =>
  accountCategory(account) === "childSavings";

function accountsAtShare<A extends RawAccount>(
  accounts: ReadonlyArray<A>,
  details: ReadonlyArray<RawAccountDetail>,
  lists: (account: A) => boolean,
): Array<A & { balance: number }> {
  const snapshot = new PortfolioSnapshot([...accounts], [...details]);
  return accounts.flatMap((acc) =>
    isSavingsAccountType(acc.type) && lists(acc)
      ? [
          {
            ...acc,
            balance:
              snapshot.getAccount(acc.id ?? "")?.nominalBalance ?? (Number(acc.balance) || 0),
          },
        ]
      : [],
  );
}

/** A row's one figure: the balance in whole pounds. */
export const savingsRowBalance = (balance: unknown): number => Math.round(Number(balance) || 0);

// ---------------------------------------------------------------------------------------------
// The strip

/** A real value: a finite figure above 0. */
export const isRealFigure = (value: number | null | undefined): value is number =>
  value !== null && value !== undefined && Number.isFinite(value) && value > 0;

/**
 * The ISA and other parts as shown, in whole pounds: rounded so the two add up to the pounds on
 * the card (ISA rounded, other = rounded total less the ISA part). A part that rounds to £0 is
 * treated as absent, so the card never says "£0 is from ISAs".
 */
export const interestShownParts = (interest: SavingsInterestEstimate) => {
  const total = Math.round(interest.total);
  const isa = Math.min(Math.max(0, Math.round(interest.isa)), total);
  return { total, isa, other: total - isa };
};

/**
 * Says what the figure is before tax and which part is tax-free (an ISA), never a judgement. ISAs
 * are tax-free under UK rules only, so elsewhere no part is called tax-free.
 */
export const interestSubtext = (interest: SavingsInterestEstimate, ukRules = true): string => {
  if (!ukRules) {
    return "An estimate, before tax.";
  }
  const shown = interestShownParts(interest);
  if (shown.isa > 0 && shown.other > 0) {
    return "An estimate, before tax. ISA interest is tax-free.";
  }
  if (shown.isa > 0) {
    return "An estimate. ISA interest is tax-free.";
  }
  return "An estimate, before tax.";
};

export type SavingsStripCard =
  | { key: "monthly"; value: number; working: FigureWorking | null }
  | { key: "interest"; value: number; subtext: string; working: FigureWorking | null }
  /** `value` null reads "None", or "Not known" with `notKnown` (an ISA was closed this tax year). */
  | { key: "isa"; value: number | null; notKnown: boolean; working: FigureWorking | null };

export interface SavingsStripInput {
  monthlySaving: number | null;
  interest: SavingsInterestEstimate | null;
  isaUsed: number | null;
  /** An adult ISA was closed this tax year: what was paid into ISAs is not known. */
  isaClosedThisTaxYear?: boolean;
  hasIsaAccount: boolean;
  /** False outside the UK: no ISA card and no tax-free line. Defaults to the UK. */
  ukRules?: boolean;
  workings?: {
    monthly?: FigureWorking | null;
    interest?: FigureWorking | null;
    isa?: FigureWorking | null;
  };
}

/**
 * The strip under the hero, in order: saved each month, interest over the next 12 months and paid
 * into ISAs this tax year. A card without a real value is left out, never shown as £0; the ISA
 * card shows only beside another card and with an ISA account. Empty means the one prompt.
 */
export function selectSavingsStrip({
  monthlySaving,
  interest,
  isaUsed,
  isaClosedThisTaxYear = false,
  hasIsaAccount,
  ukRules = true,
  workings,
}: SavingsStripInput): Array<SavingsStripCard> {
  const cards: Array<SavingsStripCard> = [];
  if (isRealFigure(monthlySaving)) {
    cards.push({
      key: "monthly",
      value: Math.round(monthlySaving),
      working: workings?.monthly ?? null,
    });
  }
  // Interest in pounds, not a blended rate: ISA interest is tax-free and other interest may not
  // be. Left out when the total rounds to £0, so the card never reads £0.
  if (interest && isRealFigure(interest.total) && Math.round(interest.total) > 0) {
    cards.push({
      key: "interest",
      value: Math.round(interest.total),
      subtext: interestSubtext(interest, ukRules),
      working: workings?.interest ?? null,
    });
  }
  if (cards.length > 0 && hasIsaAccount && ukRules) {
    cards.push({
      key: "isa",
      value: !isaClosedThisTaxYear && isRealFigure(isaUsed) ? isaUsed : null,
      notKnown: isaClosedThisTaxYear,
      // Nothing was worked out, so there is no working to show.
      working: isaClosedThisTaxYear ? null : (workings?.isa ?? null),
    });
  }
  return cards;
}

// ---------------------------------------------------------------------------------------------
// The page

/** The total and ISA figures the shared financial picture worked out. */
export interface SavingsPageInput<A extends RawAccount> {
  accounts: ReadonlyArray<A>;
  details: ReadonlyArray<RawAccountDetail>;
  savingsBalance: number;
  savingsBalanceWorking: FigureWorking | null;
  isaAllowanceUsed: number | null;
  isaAllowanceWorking: FigureWorking | null;
  /** An adult ISA was closed this tax year: what was paid into ISAs is not known. */
  isaClosedThisTaxYear?: boolean;
  /** False outside the UK, where the ISA rules do not apply. Defaults to the UK. */
  ukRules?: boolean;
}

export interface SavingsPageFigures<A extends RawAccount> {
  /** The person's own accounts, each balance at the person's share. */
  accounts: Array<A & { balance: number }>;
  /** Every listed account, a child's too, as stored, whole balances: the edit form starts from these. */
  savedAccounts: Array<A>;
  accountCount: number;
  /** Accounts marked as a child's money, in no other figure here. */
  childAccounts: Array<A & { balance: number }>;
  /** The children's savings added up; 0 with none. */
  childTotal: number;
  total: number;
  totalWorking: FigureWorking | null;
  /** Saved each month at the person's share, or null when no account stores one. */
  monthly: number | null;
  monthlyWorking: FigureWorking | null;
  /** Rate weighted by balance; seeds the forecast only, never a headline. */
  averageRate: number | null;
  /** The forecast's opening rate: `averageRate` to one place. */
  seedRate: number | null;
  interest: SavingsInterestEstimate | null;
  isaUsed: number | null;
  isaWorking: FigureWorking | null;
  isaClosedThisTaxYear: boolean;
  /** An account counts towards the adult ISA allowance, or one closed this tax year did. */
  hasIsaAccount: boolean;
  strip: Array<SavingsStripCard>;
}

export function selectSavingsPage<A extends RawAccount>(
  input: SavingsPageInput<A>,
): SavingsPageFigures<A> {
  const accounts = savingsPageAccounts(input.accounts, input.details);
  const childAccounts = childSavingsAccounts(input.accounts, input.details);
  // `balance` is at the person's share while `monthlyContribution` is the whole stored saving:
  // the engine scales it by the share, so both are on one basis.
  const { total: monthly, working: monthlyWorking } = totalMonthlySavingWithWorking(accounts);
  const averageRate = balanceWeightedRate(accounts);
  const ukRules = input.ukRules ?? true;
  const interest = estimateSavingsInterestNext12Months(accounts, { ukRules });
  const hasIsaAccount =
    ukRules &&
    (input.isaClosedThisTaxYear === true || accounts.some((acc) => isAdultIsaAccount(acc)));
  return {
    accounts,
    savedAccounts: input.accounts.filter((acc) => isSavingsAccountType(acc.type)),
    accountCount: accounts.length,
    childAccounts,
    childTotal: childAccounts.reduce((sum, acc) => sum + acc.balance, 0),
    total: input.savingsBalance,
    totalWorking: input.savingsBalanceWorking,
    monthly,
    monthlyWorking,
    averageRate,
    seedRate: averageRate === null ? null : Math.round(averageRate * 10) / 10,
    interest,
    isaUsed: input.isaAllowanceUsed,
    isaWorking: input.isaAllowanceWorking,
    isaClosedThisTaxYear: input.isaClosedThisTaxYear ?? false,
    hasIsaAccount,
    strip: selectSavingsStrip({
      monthlySaving: monthly,
      interest,
      isaUsed: input.isaAllowanceUsed,
      isaClosedThisTaxYear: input.isaClosedThisTaxYear,
      hasIsaAccount,
      ukRules,
      workings: {
        monthly: monthlyWorking,
        interest: interest?.working ?? null,
        isa: input.isaAllowanceWorking,
      },
    }),
  };
}

/** The saved rows the mobile app reads, as the API returns them. */
export interface SavingsPageRows {
  accounts?: ReadonlyArray<RawAccount> | null;
  /** Only for the ISA figure: an ISA closed this tax year makes it not known. */
  closedAccounts?: ReadonlyArray<RawAccount> | null;
  details?: ReadonlyArray<RawAccountDetail> | null;
  /** The date the ISA months and the tax year are read from. */
  today: Date;
  /** The current Europe/London month, "YYYY-MM": later recorded months are left out. */
  currentMonth: string;
  /** False outside the UK, where the ISA rules do not apply. Defaults to the UK. */
  ukRules?: boolean;
}

export interface SavingsPage extends SavingsPageFigures<RawAccount> {
  recordedReturns: Array<RecordedReturnRow>;
  ratesContext: UkTaxYearContext;
}

/**
 * The Savings page from the API rows: the one call the mobile app's Savings screen makes. The
 * total and the ISA figure are the shared picture's selectors over the same rows web's loader
 * reads, so the two pages agree.
 */
export function selectSavingsPageFromRows(rows: SavingsPageRows): SavingsPage {
  const accounts: ReadonlyArray<RawAccount> = Array.isArray(rows.accounts) ? rows.accounts : [];
  const details: ReadonlyArray<RawAccountDetail> = Array.isArray(rows.details) ? rows.details : [];
  const totals = selectSavingsTotals(new PortfolioSnapshot([...accounts], [...details]));
  const isa = selectIsaAllowanceDetails(accounts, rows.today, rows.closedAccounts ?? []);
  return {
    ...selectSavingsPage({
      accounts,
      details,
      savingsBalance: totals.balance,
      savingsBalanceWorking: totals.working,
      isaAllowanceUsed: isa.used,
      isaAllowanceWorking: isa.working,
      isaClosedThisTaxYear: isa.closedThisTaxYear,
      ukRules: rows.ukRules,
    }),
    recordedReturns: selectRecordedReturns(accounts, details, rows.currentMonth),
    ratesContext: getUkTaxYearContext(rows.today),
  };
}

// ---------------------------------------------------------------------------------------------
// The zone's starting line

/**
 * What the estimate starts from: the saved total and, when one is saved, the monthly amount going
 * in.
 */
export function savingsZoneBasis(
  total: number,
  monthly: number | null,
  formatPounds: (value: number) => string,
): string {
  return monthly !== null && monthly > 0
    ? `Starting from your savings of ${formatPounds(total)} and ${formatPounds(monthly)} a month going in.`
    : `Starting from your savings of ${formatPounds(total)}.`;
}

// ---------------------------------------------------------------------------------------------
// Balance over time

/**
 * Inflation allowed for when the estimate is shown in today's money, in percent. The same figure
 * and the same real-rate conversion as the retirement projection (E33 RD6).
 */
export const TODAYS_MONEY_INFLATION = DEFAULT_RETIREMENT_INFLATION_RATE * 100;

/** Longest goal search, in months (50 years). */
export const GOAL_SEARCH_MONTHS = 600;

/** The years ahead the forecast opens on. */
export const DEFAULT_FORECAST_YEARS = 5;

export interface SavingsProjectionInput {
  /** Today's total across the saved accounts. */
  starting: number;
  /** Paid in each month. */
  monthly: number;
  /** AER, in percent. */
  rate: number;
  years: number;
  /** Allows for `TODAYS_MONEY_INFLATION` with the real rate (Fisher relation). */
  todaysMoney: boolean;
}

export interface SavingsProjectionPoint {
  /** 0 is today. */
  year: number;
  balance: number;
}

export interface SavingsProjection {
  points: Array<SavingsProjectionPoint>;
  final: number;
  /** New money paid in over the period (the monthly amount times the months). */
  paidIn: number;
  /** Growth on top of the starting amount and the money paid in. Never below 0. */
  interest: number;
  /** The rate actually used, after any inflation adjustment. */
  effectiveRate: number;
  /** True when the balance never changes (nothing paid in and no growth): no chart is drawn. */
  flat: boolean;
}

const positiveOrZero = (n: number): number => (Number.isFinite(n) && n > 0 ? n : 0);

export const effectiveRateOf = (rate: number, todaysMoney: boolean): number =>
  todaysMoney
    ? Math.max(
        0,
        calculateRealRate(positiveOrZero(rate) / 100, DEFAULT_RETIREMENT_INFLATION_RATE) * 100,
      )
    : positiveOrZero(rate);

/** Monthly compounding at the AER over whole years, with the monthly amount added each month. */
export function projectSavings(input: SavingsProjectionInput): SavingsProjection {
  const effectiveRate = effectiveRateOf(input.rate, input.todaysMoney);
  const projection = projectCompoundSavings({
    starting: input.starting,
    monthly: input.monthly,
    annualRatePct: effectiveRate,
    years: input.years,
  });
  return { ...projection, effectiveRate };
}

export type GoalResult =
  | { status: "reached" }
  | { status: "months"; months: number }
  | { status: "not-reached" };

/** Months until the balance first reaches `goal`, searching up to `GOAL_SEARCH_MONTHS`. */
export function monthsToGoal(input: {
  starting: number;
  monthly: number;
  effectiveRate: number;
  goal: number;
}): GoalResult {
  return calculateMonthsToSavingsGoal({
    starting: input.starting,
    monthly: input.monthly,
    annualRatePct: input.effectiveRate,
    goal: input.goal,
    maxMonths: GOAL_SEARCH_MONTHS,
  });
}

/** The forecast's inputs. Unknown saved values stay null (an empty field), never 0. */
export interface SavingsForecastValues {
  monthly: number | null;
  rate: number | null;
  years: number;
  todaysMoney: boolean;
  goal: number | null;
}

export interface SavingsForecast {
  projection: SavingsProjection;
  /** Null without a goal above 0. */
  goal: GoalResult | null;
  /** The goal search's limit in years, for "not within 50 years". */
  goalSearchYears: number;
}

/**
 * "Balance over time": the projection at the typed monthly amount (never below £0: the forecast
 * does not draw the savings down), and the time to the goal on the same rate.
 */
export function selectSavingsForecast(
  values: SavingsForecastValues,
  starting: number,
): SavingsForecast {
  const monthly = Math.max(0, values.monthly ?? 0);
  const projection = projectSavings({
    starting,
    monthly,
    rate: values.rate ?? 0,
    years: values.years,
    todaysMoney: values.todaysMoney,
  });
  const goal = values.goal !== null && values.goal > 0 ? values.goal : null;
  return {
    projection,
    goal:
      goal === null
        ? null
        : monthsToGoal({ starting, monthly, effectiveRate: projection.effectiveRate, goal }),
    goalSearchYears: GOAL_SEARCH_MONTHS / 12,
  };
}

let countFormatter: Intl.NumberFormat | undefined;
const countFormat = () =>
  (countFormatter ??= new Intl.NumberFormat("en-GB", { maximumFractionDigits: 0 }));

const plural = (n: number, one: string, many: string): string =>
  `${countFormat().format(n)} ${n === 1 ? one : many}`;

/** Durations over 24 months read as years and months (plan P8): "3 years 4 months". */
export function formatSavingsDuration(totalMonths: number): string {
  const months = Math.max(0, Math.round(totalMonths));
  if (months < 24) {
    return plural(months, "month", "months");
  }
  const years = Math.floor(months / 12);
  const rest = months % 12;
  return rest === 0
    ? plural(years, "year", "years")
    : `${plural(years, "year", "years")} ${plural(rest, "month", "months")}`;
}

export const formatSavingsYears = (years: number): string => plural(years, "year", "years");

let rateFormatter: Intl.NumberFormat | undefined;
const rateFormat = () =>
  (rateFormatter ??= new Intl.NumberFormat("en-GB", {
    minimumFractionDigits: 0,
    maximumFractionDigits: 1,
  }));

/** A computed rate, to at most 1 decimal place like the rate input (plan P8): "4%", "6.4%". */
export const formatSavingsRate = (rate: number): string => `${rateFormat().format(rate)}%`;

// ---------------------------------------------------------------------------------------------
// Time to a target

/**
 * The target the tool opens with: the next round £5,000 above the starting amount. An
 * illustration so the tab never opens empty, never a suggested goal.
 */
export const defaultDepositTarget = (startingAmount: number | null): number =>
  (Math.floor(Math.max(0, startingAmount ?? 0) / 5000) + 1) * 5000;

/** "Time to a target"'s inputs. Unknown values stay null, never 0. */
export interface DepositTimelineValues {
  targetDeposit: number | null;
  monthlySaving: number | null;
  startingAmount: number | null;
}

export type DepositOutcome =
  | { kind: "empty" }
  | { kind: "reached" }
  | { kind: "not-reachable" }
  | { kind: "not-within"; years: number }
  | { kind: "months"; months: number; target: number; stillToSave: number };

/**
 * The time to the target at the monthly saving, with interest at `annualRatePct` (an AER, in
 * percent) added monthly (owner, 20 December 2026). The Savings page passes the accounts' rate
 * weighted by balance, the rate the forecast opens with (`seedRate`); 0 or none counts no
 * interest. The search stops at `GOAL_SEARCH_MONTHS`, as the forecast's goal does.
 */
export function depositOutcome(
  values: DepositTimelineValues,
  annualRatePct: number | null = 0,
): DepositOutcome {
  if (values.targetDeposit === null || !(values.targetDeposit > 0)) {
    return { kind: "empty" };
  }
  const starting = values.startingAmount ?? 0;
  const result = monthsToTarget({
    target: values.targetDeposit,
    starting,
    monthly: values.monthlySaving ?? 0,
    annualRatePct: annualRatePct ?? 0,
    maxMonths: GOAL_SEARCH_MONTHS,
  });
  if (result.status === "reached") {
    return { kind: "reached" };
  }
  if (result.status === "not-reachable") {
    return { kind: "not-reachable" };
  }
  if (result.status === "not-within") {
    return { kind: "not-within", years: result.maxMonths / 12 };
  }
  return {
    kind: "months",
    months: result.months,
    target: values.targetDeposit,
    stillToSave: values.targetDeposit - starting,
  };
}

/** A calendar month: `month` 1 (January) to 12. */
export interface CalendarMonth {
  year: number;
  month: number;
}

/** The month a target is met, `months` whole months after `from` ("Reached by"). */
export function depositReachedBy(from: CalendarMonth, months: number): CalendarMonth {
  const index = from.year * 12 + (from.month - 1) + months;
  return { year: Math.floor(index / 12), month: (index % 12) + 1 };
}

// ---------------------------------------------------------------------------------------------
// Recorded returns

const numberOrNull = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

const MONTH_KEY = /^(\d{4})-(\d{2})$/;

/** True when the month is after the "YYYY-MM" month key. */
function isAfterMonth(month: number, year: number, currentMonth: string): boolean {
  const m = MONTH_KEY.exec(currentMonth);
  if (!m) {
    return false;
  }
  const currentY = Number(m[1]);
  const currentM = Number(m[2]);
  return year > currentY || (year === currentY && month > currentM);
}

/**
 * The recorded months of an investment account for its estimated return: months up to
 * `currentMonth` ("YYYY-MM", the Europe/London month) only, never the carried saved balance. A
 * "No change" month (`source` "confirmed") repeats the last balance rather than recording one, so
 * it is left out: counted, it would read as a month of 0% growth. So are the month a closed account
 * closed and any after it: the £0 is money moved out, not a fall in value.
 */
export function recordedReturnBalances(
  details: ReadonlyArray<{ month?: unknown; year?: unknown; value?: unknown; source?: unknown }>,
  currentMonth: string,
  closedMonth: string | null = null,
): Array<RecordedBalance> {
  const balances: Array<RecordedBalance> = [];
  for (const d of details) {
    if (d.source === "confirmed") {
      continue;
    }
    const row = { month: Number(d.month), year: Number(d.year), value: Number(d.value) };
    if (
      Number.isInteger(row.month) &&
      Number.isInteger(row.year) &&
      Number.isFinite(row.value) &&
      !isAfterMonth(row.month, row.year, currentMonth) &&
      (closedMonth === null || `${row.year}-${String(row.month).padStart(2, "0")}` < closedMonth)
    ) {
      balances.push(row);
    }
  }
  return balances;
}

/** The account fields the recorded returns read. */
export interface RecordedReturnAccount {
  /** Accounts without an id (not yet saved) are left out. */
  id?: string;
  name?: string | null;
  type?: string | null;
  /** For an investment account, the person's own "Estimated annual return" (5 means 5%). */
  interestRate?: number | string | null;
  monthlyContribution?: number | string | null;
  /** The day it was closed, "YYYY-MM-DD"; null or absent while it is open. */
  closedOn?: string | null;
}

/** A monthly balance row, as the API returns it. */
export interface RecordedReturnDetail {
  accountId?: string;
  account_id?: string;
  month?: unknown;
  year?: unknown;
  value?: unknown;
  source?: unknown;
}

export interface RecordedReturnRow {
  id: string;
  name: string;
  /** The person's own "Estimated annual return" (5 means 5%), or null. */
  assumed: number | null;
  monthly: number | null;
  balances: Array<RecordedBalance>;
  result: RecordedReturnResult;
}

/**
 * "Estimated return from your recorded balances": one row per saved investment account (Stocks
 * and Shares ISAs and general investment accounts, which have no fixed rate), with its recorded
 * months and the return worked out from them.
 */
export function selectRecordedReturns(
  accounts: ReadonlyArray<RecordedReturnAccount>,
  details: ReadonlyArray<RecordedReturnDetail>,
  currentMonth: string,
): Array<RecordedReturnRow> {
  return accounts.flatMap((a) => {
    if (a.type !== "Investment" || !a.id) {
      return [];
    }
    const id = a.id;
    const monthly = numberOrNull(a.monthlyContribution);
    const balances = recordedReturnBalances(
      details.filter((d) => String(d.accountId ?? d.account_id ?? "") === id),
      currentMonth,
      closedMonthOf(a),
    );
    const row = {
      id,
      name: a.name || "Investment account",
      assumed: numberOrNull(a.interestRate),
      monthly,
      balances,
      result: estimateRecordedReturn({ balances, monthlyContribution: monthly }),
    };
    return [row];
  });
}
