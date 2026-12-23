import { categorizeAccountType } from "./account-category.js";
import { isBuyToLetAccount } from "./buy-to-let.js";
import { pickHomeProperty } from "./home-equity.js";
import type { HomeProperty } from "./home-equity.js";
import { resolveAccountOwnership, resolveAccountSharePercent } from "./joint-share.js";
import type { AccountShareInput } from "./joint-share.js";
import {
  calculateMortgagePayment,
  compareMortgageRates,
  estimateMortgageAtFixEnd,
  simulateMortgageOverpayment,
} from "./mortgage.js";
import type { CompareMortgageRatesResult, MortgageOverpaymentScheduleResult } from "./mortgage.js";
import { isFigureKnown } from "./picture/figure.js";
import { selectFixedRateEnds } from "./picture/selectors/housing-cost.js";
import type { AccountFixedRateEnd, FixedRateEndFact } from "./picture/selectors/housing-cost.js";
import { selectLoanToValue } from "./picture/selectors/loan-to-value.js";
import { PortfolioSnapshot } from "./portfolio.js";
import type { RawAccount, RawAccountDetail } from "./portfolio.js";
import { roundEstimate } from "./round-estimate.js";
import { getUkCalendarDateNumbers } from "./uk-tax-year-calendar.js";

/**
 * The Mortgage page's figures and rules (E12 S11): the sums and decisions web's Mortgage page made
 * outside the engine, moved here so web and the mobile app's Mortgage screen call one function
 * each. Facts and figures only: the words stay with each app's copy, apart from the durations,
 * rates and dates both apps write the same way.
 */

export type RepaymentType = "repayment" | "interest-only";
export type MortgageCategory = "residential" | "btl";

/**
 * The page works on the whole loan and the whole property value (E34). A joint account counts at
 * the user's share in net worth, but an overpayment pays the whole loan and loan to value is the
 * whole loan over the whole property, so the page reads its figures from rows with the ownership
 * fields removed. The input rows are not changed.
 */
export function withWholeBalances<T extends object>(
  accounts: ReadonlyArray<T>,
): Array<Omit<T, "ownership" | "sharePercent">> {
  return accounts.map((account) => {
    const {
      ownership: _ownership,
      sharePercent: _sharePercent,
      ...rest
    } = account as T & {
      ownership?: unknown;
      sharePercent?: unknown;
    };
    return rest;
  });
}

/** True when the account is counted as joint (an ISA or pension never is). */
export function isJointAccount(account: AccountShareInput | null | undefined): boolean {
  return !!account && resolveAccountOwnership(account) === "joint";
}

/**
 * Monthly mortgage payment, or 0 when the balance, rate or (for repayment) term is missing, so
 * callers never show NaN or Infinity. The page keeps an unknown rate as 0, so here a rate of 0
 * means "not entered" rather than a 0% mortgage.
 */
export function monthlyMortgagePayment(
  loanAmount: number,
  annualRatePct: number,
  termYears: number,
  type: RepaymentType = "repayment",
): number {
  if (!(annualRatePct > 0)) {
    return 0;
  }
  return calculateMortgagePayment(loanAmount, annualRatePct, termYears, type);
}

const plural = (n: number, unit: string): string => `${n} ${unit}${n === 1 ? "" : "s"}`;

/** A number of months as "18 years 2 months", dropping a zero part; zero reads "0 months". */
export const formatDuration = (months: number): string => {
  const total = Math.max(0, Math.round(months));
  const years = Math.floor(total / 12);
  const rest = total % 12;
  const parts: Array<string> = [];
  if (years > 0) {
    parts.push(plural(years, "year"));
  }
  if (rest > 0 || years === 0) {
    parts.push(plural(rest, "month"));
  }
  return parts.join(" ");
};

/** Years (possibly fractional, from a stored term in months) as "18 years 2 months". */
export const formatYearsLeft = (years: number): string => formatDuration(years * 12);

/** Fraction digits that show a rate as entered: 4 -> 0, 4.5 -> 1, 4.25 -> 2 (at most 2). */
export const rateFractionDigits = (rate: number): number => {
  const hundredths = Math.round(Math.abs(rate) * 100);
  if (hundredths % 100 === 0) {
    return 0;
  }
  return hundredths % 10 === 0 ? 1 : 2;
};

// Made on first use, not when the module loads: a module-level `new` is a side effect a bundler
// must keep, so the marketing site's chunks would carry this module even though they never call it.
let rateFormatter: Intl.NumberFormat | undefined;
const rateFormat = () =>
  (rateFormatter ??= new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 }));

/** A rate as entered, with the percent sign: "4.5%". */
export const formatRate = (rate: number): string => `${rateFormat().format(rate)}%`;

const MONTH_KEY = /^(\d{4})-(\d{2})(?:-(\d{2}))?$/;
let shortMonthYearFormatter: Intl.DateTimeFormat | undefined;
const shortMonthYear = () =>
  (shortMonthYearFormatter ??= new Intl.DateTimeFormat("en-GB", {
    month: "short",
    year: "numeric",
    timeZone: "UTC",
  }));

/**
 * "Jan 2045" for a stored ISO date ("2045-01-01"), or `null` when it cannot be read. Read in UTC,
 * so a month never shifts; en-GB writes September as "Sept", which is written "Sep" here, as on
 * every chart.
 */
export const formatIsoMonthYear = (iso: string): string | null => {
  const text = iso.slice(0, 10);
  const key = MONTH_KEY.exec(text);
  const date = key
    ? new Date(Date.UTC(Number(key[1]), Number(key[2]) - 1, key[3] ? Number(key[3]) : 1))
    : new Date(text);
  if (Number.isNaN(date.getTime())) {
    return null;
  }
  return shortMonthYear()
    .format(date)
    .replaceAll(/\bSept\b/g, "Sep");
};

/** Loan to value to at most 1 decimal place, trailing zero dropped: 60 -> "60%", 38.7 -> "38.7%". */
export const ltvFractionDigits = (ltv: number): number =>
  Number.isInteger(Math.round(ltv * 10) / 10) ? 0 : 1;

/** The stored fix-end fact as the one line states it. */
export interface RefinanceWarning {
  /** Whole calendar months until the fixed rate ends, never below 0. */
  diffMonths: number;
  /** The renewal date as stored (ISO date). */
  date: string;
  /** True once the end date has passed. When absent, a diffMonths of 0 or less means ended. */
  ended?: boolean;
}

/** The fact itself, with no judgement: when the stored fixed rate ends. */
export const fixedRateEndSentence = ({ diffMonths, ended }: RefinanceWarning): string => {
  if (ended ?? diffMonths <= 0) {
    return "Your fixed rate has ended.";
  }
  if (diffMonths <= 0) {
    return "Your fixed rate ends in less than a month.";
  }
  return `Your fixed rate ends in ${diffMonths} ${diffMonths === 1 ? "month" : "months"}.`;
};

/** The monthly payment saved on an account (its monthly contribution), or 0 when none is saved. */
export const storedMonthlyPayment = (
  rows: ReadonlyArray<{ id?: string }>,
  id: string | null,
): number => {
  if (!id) {
    return 0;
  }
  const row = rows.find((a) => a.id === id) as { monthlyContribution?: unknown } | undefined;
  const stored = Number(row?.monthlyContribution);
  return Number.isFinite(stored) && stored > 0 ? stored : 0;
};

/** The account row fields this page reads. */
export interface MortgagePageRow {
  id?: string;
  name?: string | null;
  type?: string;
  accountSubtype?: string | null;
  ownership?: "sole" | "joint" | string | null;
  sharePercent?: number | string | null;
  /** Mortgage accounts: the Property account the mortgage is on (system audit slice 4). */
  linkedAccountId?: string | null;
  /** Mortgage accounts: how it is repaid, or null when not saved. */
  repaymentType?: RepaymentType | null;
  interestRate?: unknown;
  termMonths?: unknown;
  monthlyContribution?: unknown;
  /** The saved balance: a property's value. */
  balance?: number | string | null;
  updatedAt?: unknown;
}

const isPropertyRow = (row: MortgagePageRow): boolean =>
  categorizeAccountType(row.type) === "property";

/**
 * The property a mortgage is on: the one it is linked to, else (residential) the home that
 * `pickHomeProperty` finds, so a rental is never the home, or (buy to let) the one rental property
 * no other mortgage is linked to. More than one candidate is ambiguous, and nothing is offered or
 * written (HM-3, HM-4).
 */
export const propertyForMortgage = <R extends MortgagePageRow>(
  rows: ReadonlyArray<R>,
  mortgage: R | null,
  category: MortgageCategory,
): HomeProperty<R> => {
  const withId = rows.filter((row) => !!row.id);
  const linkedId = mortgage?.linkedAccountId;
  const linked = linkedId
    ? withId.find((row) => row.id === linkedId && isPropertyRow(row))
    : undefined;
  const taken = new Set<string | undefined>(
    withId.flatMap((row) =>
      row.id !== mortgage?.id && row.linkedAccountId ? [row.linkedAccountId] : [],
    ),
  );
  if (category === "btl") {
    if (linked) {
      return { status: "one", account: linked };
    }
    const free = withId.filter(
      (row) => isPropertyRow(row) && isBuyToLetAccount(row) && !taken.has(row.id),
    );
    if (free.length === 0) {
      return { status: "none" };
    }
    if (free.length === 1) {
      return { status: "one", account: free[0] as R };
    }
    return { status: "ambiguous", accounts: free };
  }
  if (linked && !isBuyToLetAccount(linked)) {
    return { status: "one", account: linked };
  }
  const home = pickHomeProperty(withId, { forMortgageId: mortgage?.id });
  // The choice offered leaves out a home another mortgage is on, as the phone's form does.
  return home.status === "ambiguous"
    ? { status: "ambiguous", accounts: home.accounts.filter((row) => !taken.has(row.id)) }
    : home;
};

type SnapshotAccounts = NonNullable<ConstructorParameters<typeof PortfolioSnapshot>[0]>;
type SnapshotDetails = ConstructorParameters<typeof PortfolioSnapshot>[1];
type MortgageRow = { id?: unknown; interestRate?: unknown; termMonths?: unknown };

interface SavedMortgageFigures {
  balance: number | null;
  rate: number | null;
  termYears: number | null;
}

/**
 * One mortgage account's saved figures, read from the whole-loan rows: each is null when it is not
 * saved (not above 0), so the caller decides what an unsaved figure falls back to. `row` defaults
 * to the account whose id is `id`. Nothing is assumed and nothing is written.
 */
export const savedMortgageFigures = (
  accounts: SnapshotAccounts,
  accountDetails: SnapshotDetails,
  id: string,
  row: MortgageRow | undefined = (accounts as unknown as ReadonlyArray<MortgageRow>).find(
    (a) => a.id === id,
  ),
): SavedMortgageFigures => {
  const balance = new PortfolioSnapshot(
    withWholeBalances(accounts),
    accountDetails,
  ).getLatestBalance(id);
  const rate = Number(row?.interestRate);
  const termMonths = Number(row?.termMonths);
  return {
    balance: balance > 0 ? balance : null,
    rate: rate > 0 ? rate : null,
    termYears: termMonths > 0 ? termMonths / 12 : null,
  };
};

interface FirstResidentialFigures {
  accountId: string | null;
  loanAmount: number;
  interestRate: number;
  remainingTerm: number;
}

/**
 * The first residential mortgage account and its saved figures, read as `savedMortgageFigures`
 * reads them: a balance, rate or term that is not saved stays at its fallback (the profile
 * balance, or 0 for empty).
 */
export const firstResidentialFigures = (
  accounts: SnapshotAccounts,
  accountDetails: SnapshotDetails,
  profileBalance: number,
): FirstResidentialFigures => {
  const rows = accounts as unknown as ReadonlyArray<
    MortgageRow & { type?: string; name?: string | null; accountSubtype?: string | null }
  >;
  const first = rows.find((a) => a.type === "Mortgage" && !isBuyToLetAccount(a) && !!a.id);
  if (!first) {
    return { accountId: null, loanAmount: profileBalance, interestRate: 0, remainingTerm: 0 };
  }
  const id = String(first.id);
  const saved = savedMortgageFigures(accounts, accountDetails, id, first);
  return {
    accountId: id,
    loanAmount: saved.balance ?? profileBalance,
    interestRate: saved.rate ?? 0,
    remainingTerm: saved.termYears ?? 0,
  };
};

interface MortgageAccountFigures {
  balance: number;
  rate: number;
  term: number;
}

/**
 * One mortgage account's stored figures for the page when it is chosen: unset values are 0
 * (empty). The balance is the whole loan (E34).
 */
export const mortgageAccountFigures = (
  accounts: SnapshotAccounts,
  accountDetails: SnapshotDetails,
  id: string,
): MortgageAccountFigures => {
  const account = (accounts as unknown as ReadonlyArray<MortgageRow>).find((a) => a.id === id);
  const balance = new PortfolioSnapshot(
    withWholeBalances(accounts),
    accountDetails,
  ).getLatestBalance(id);
  const rate = Number(account?.interestRate);
  const termMonths = Number(account?.termMonths);
  return {
    balance: Math.max(balance || 0, 0),
    rate: Math.max(rate || 0, 0),
    term: termMonths > 0 ? termMonths / 12 : 0,
  };
};

/**
 * The term buy to let's what-if tools start from: the one saved on the buy-to-let mortgage when
 * there is exactly one, else 0 (P40). Read only.
 */
export const btlAccountTerm = (
  accounts: ReadonlyArray<{
    type?: string;
    name?: string | null;
    accountSubtype?: string | null;
    termMonths?: unknown;
  }>,
): number => {
  const btlMortgages = accounts.filter((a) => a.type === "Mortgage" && isBuyToLetAccount(a));
  const termMonths = btlMortgages.length === 1 ? Number(btlMortgages[0]?.termMonths) : 0;
  return termMonths > 0 ? termMonths / 12 : 0;
};

const readableDate = (iso: string | null | undefined): iso is string =>
  !!iso && !Number.isNaN(new Date(iso).getTime());

/**
 * What "Last updated" on the Saved line dates from: a day (this session's save, else when the
 * profile was last changed) or the newest recorded month for the chosen account. Each app writes
 * the words and the date in its own way.
 */
export type MortgageLastUpdated =
  | { kind: "day"; iso: string }
  | { kind: "month"; year: number; month: number };

/**
 * "Last updated" for the Saved line: this session's save, else the newest stored month for the
 * selected account, else when the profile was last changed. Null when none is known.
 */
export function mortgageLastUpdated(input: {
  savedAt: string | null;
  selectedAccountId: string | null;
  details: ReadonlyArray<{ accountId?: unknown; year: number; month: number }>;
  profileUpdatedAt?: string | null;
}): MortgageLastUpdated | null {
  if (readableDate(input.savedAt)) {
    return { kind: "day", iso: input.savedAt };
  }
  if (input.selectedAccountId) {
    const rows = input.details.filter((row) => String(row.accountId) === input.selectedAccountId);
    const latest = rows.reduce<(typeof rows)[number] | null>(
      (best, row) =>
        !best || row.year * 12 + row.month > best.year * 12 + best.month ? row : best,
      null,
    );
    if (latest) {
      return { kind: "month", year: latest.year, month: latest.month };
    }
  }
  return readableDate(input.profileUpdatedAt) ? { kind: "day", iso: input.profileUpdatedAt } : null;
}

/** A figure the partial state shows, in this order; at most two are shown. */
export type MortgagePartialFigure =
  | { kind: "balance"; value: number }
  | { kind: "payment"; value: number }
  | { kind: "rate"; value: number }
  | { kind: "yearsLeft"; value: number };

/** Why loan to value is left out, when it is. */
export type LoanToValueGap =
  | "ambiguous-home"
  | "ambiguous-rental"
  | "no-home-value"
  | "no-property-value";

/** What the page reads: the saved rows and the figures the page holds for the chosen mortgage. */
export interface MortgagePageInput {
  /** The account rows, with anything saved on the page laid over them. */
  accounts: ReadonlyArray<MortgagePageRow>;
  details: ReadonlyArray<RawAccountDetail>;
  profile?: {
    hasMortgage?: boolean | null;
    housingStatus?: string | null;
    updatedAt?: string | null;
  } | null;
  category: MortgageCategory;
  selectedAccountId: string | null;
  /** The saved figures the page holds: 0 when not saved. */
  loanAmount: number;
  interestRate: number;
  remainingTerm: number;
  /** The picture's fix-end facts for every mortgage account. */
  fixedRateEnds: ReadonlyArray<AccountFixedRateEnd>;
  /** When this session last saved, or null. */
  savedAt?: string | null;
}

export interface MortgagePage {
  isBtl: boolean;
  mortgageAccounts: Array<MortgagePageRow>;
  btlMortgageAccounts: Array<MortgagePageRow>;
  rentalProperties: Array<MortgagePageRow>;
  /** The mortgage accounts of the shown kind. */
  categoryAccounts: Array<MortgagePageRow>;
  selectedMortgageRow: MortgagePageRow | null;
  /** The shown kind's selected account, or null. */
  selectedAccount: MortgagePageRow | null;
  /** The property the selected mortgage is on, ambiguous with two or more candidates. */
  propertyChoice: HomeProperty<MortgagePageRow>;
  homeRow: MortgagePageRow | null;
  homeAmbiguous: boolean;
  /** The property's saved whole value, or 0. */
  savedPropertyValue: number;
  /** The user's share of the mortgage when it is joint, else null. */
  mortgageSharePercent: number | null;
  /** The user's share of the property for equity, else null. */
  homeSharePercent: number | null;
  /** Saved on the account, else repayment (residential) or interest-only (buy to let). */
  mortgageType: RepaymentType;
  /** The payment saved on the selected residential mortgage, or 0. */
  storedPayment: number;
  /** The payment worked out from balance, rate and term, or 0 when one is missing. */
  currentMonthlyPayment: number;
  knownMonthlyPayment: number | null;
  /** The one payment figure on the page: the saved payment, else the estimate. */
  pagePayment: number | null;
  /** What is missing, in order; buy to let never asks for years left. */
  missingMortgageDetails: Array<string>;
  isComplete: boolean;
  /** The partial state's plain figures, at most two. */
  partialFigures: Array<MortgagePartialFigure>;
  /** Loan to value as a percentage, or null with the reason. */
  loanToValue: { percent: number; fractionDigits: number } | null;
  loanToValueGap: LoanToValueGap | null;
  selectedFixEnd: AccountFixedRateEnd | null;
  /** Within six months of the end, or once it has ended (residential only). */
  refinanceWarning: RefinanceWarning | null;
  hasResidential: boolean;
  hasBtl: boolean;
  showCategoryTabs: boolean;
  noAccount: boolean;
  /** No mortgage account of the shown kind and none on record, so nothing is assumed. */
  assumesNoMortgage: boolean;
  /** The hero: the saved payment when there is one, else the saved balance. */
  heroIsPayment: boolean;
  /** "Fixed until Jan 2027", "Fixed rate has ended", or the repayment type. */
  heroSubline: string;
  /** The page shows the whole loan of a joint mortgage. */
  jointBalance: boolean;
  /** The equity row, or null with no property value or two possible homes. */
  homeEquity: {
    homeValue: number;
    homeSharePercent: number | null;
    mortgageBalance: number;
    mortgageSharePercent: number | null;
  } | null;
  lastUpdated: MortgageLastUpdated | null;
}

/** The mortgages and rentals on record, by kind, and which kinds the page has something for. */
function mortgageKinds(
  rows: ReadonlyArray<MortgagePageRow>,
  profile: MortgagePageInput["profile"],
) {
  const mortgageAccounts = rows.filter((acc) => acc.type === "Mortgage" && !isBuyToLetAccount(acc));
  const btlMortgageAccounts = rows.filter(
    (acc) => acc.type === "Mortgage" && isBuyToLetAccount(acc),
  );
  const rentalProperties = rows.filter(
    (row) => !!row.id && isPropertyRow(row) && isBuyToLetAccount(row),
  );
  const hasResidential =
    mortgageAccounts.length > 0 || !!profile?.hasMortgage || profile?.housingStatus === "mortgage";
  const hasBtl = btlMortgageAccounts.length > 0 || rentalProperties.length > 0;
  return { mortgageAccounts, btlMortgageAccounts, rentalProperties, hasResidential, hasBtl };
}

/** The Mortgage page's figures for the chosen mortgage. Saved figures only. */
export function selectMortgagePage(input: MortgagePageInput): MortgagePage {
  const { accounts, details, category, selectedAccountId, loanAmount, interestRate } = input;
  const remainingTerm = input.remainingTerm;
  const profile = input.profile ?? {};
  const isBtl = category === "btl";
  const rows = accounts as Array<MortgagePageRow>;

  const selectedFixEnd = selectedAccountId
    ? (input.fixedRateEnds.find((fact) => fact.accountId === selectedAccountId) ?? null)
    : null;
  const storedPayment =
    isBtl || !selectedAccountId ? 0 : storedMonthlyPayment(rows, selectedAccountId);
  const { mortgageAccounts, btlMortgageAccounts, rentalProperties, hasResidential, hasBtl } =
    mortgageKinds(rows, profile);
  const categoryAccounts = isBtl ? btlMortgageAccounts : mortgageAccounts;
  const selectedMortgageRow = selectedAccountId
    ? (rows.find((a) => a.id === selectedAccountId) ?? null)
    : null;

  const propertyChoice = propertyForMortgage(rows, selectedMortgageRow, category);
  const homeRow = propertyChoice.status === "one" ? propertyChoice.account : null;
  const homeAmbiguous = propertyChoice.status === "ambiguous";
  const wholeSnapshot = new PortfolioSnapshot(withWholeBalances(rows) as Array<RawAccount>, [
    ...details,
  ]);
  const savedPropertyValue = homeRow
    ? Math.max(0, wholeSnapshot.getLatestBalance(String(homeRow.id)))
    : 0;
  const mortgageSharePercent = isJointAccount(selectedMortgageRow)
    ? resolveAccountSharePercent(selectedMortgageRow)
    : null;
  const homeSharePercent = homeRow
    ? isJointAccount(homeRow)
      ? resolveAccountSharePercent(homeRow)
      : null
    : mortgageSharePercent;
  const mortgageType: RepaymentType =
    selectedMortgageRow?.repaymentType ?? (isBtl ? "interest-only" : "repayment");

  const currentMonthlyPayment = monthlyMortgagePayment(
    loanAmount,
    interestRate,
    remainingTerm,
    mortgageType,
  );
  const missingMortgageDetails = [
    loanAmount > 0 ? null : "balance",
    interestRate > 0 ? null : "interest rate",
    remainingTerm > 0 || isBtl ? null : "years left",
  ].filter((x): x is string => x !== null);
  const knownMonthlyPayment = currentMonthlyPayment > 0 ? currentMonthlyPayment : null;

  const partial: Array<MortgagePartialFigure> = [];
  if (loanAmount > 0) {
    partial.push({ kind: "balance", value: loanAmount });
  }
  if (knownMonthlyPayment !== null) {
    partial.push({ kind: "payment", value: Math.round(knownMonthlyPayment) });
  }
  if (interestRate > 0) {
    partial.push({ kind: "rate", value: interestRate });
  }
  if (!isBtl && remainingTerm > 0) {
    partial.push({ kind: "yearsLeft", value: remainingTerm });
  }

  // Residential loan to value: the selected mortgage over residential Property accounts, whole
  // loan over whole value (E34). Buy to let: the whole mortgage over the rental it is on.
  const residentialLtvFigure = selectLoanToValue(wholeSnapshot, {
    mortgageAccountId: selectedAccountId,
  });
  const residentialLtv = isFigureKnown(residentialLtvFigure) ? residentialLtvFigure.value : null;
  const propertyValue = isBtl ? savedPropertyValue : (residentialLtv?.homeValue ?? 0);
  const ltvLoan = isBtl ? loanAmount : (residentialLtv?.mortgageBalance ?? 0);
  const hasLtvData = ltvLoan > 0 && propertyValue > 0;
  const currentLtv = !hasLtvData
    ? 0
    : !isBtl && residentialLtv
      ? residentialLtv.percent
      : (ltvLoan / propertyValue) * 100;

  const refinanceWarning =
    !isBtl && selectedFixEnd && (selectedFixEnd.ended || selectedFixEnd.monthsRemaining <= 6)
      ? {
          diffMonths: selectedFixEnd.monthsRemaining,
          ended: selectedFixEnd.ended,
          date: selectedFixEnd.date,
        }
      : null;

  const noAccount = categoryAccounts.length === 0;

  const fixEndText =
    !isBtl && selectedFixEnd
      ? selectedFixEnd.ended
        ? "Fixed rate has ended"
        : (() => {
            const when = formatIsoMonthYear(selectedFixEnd.date);
            return when ? `Fixed until ${when}` : undefined;
          })()
      : undefined;
  const typeText = mortgageType === "interest-only" ? "Interest-only" : "Repayment";
  const selectedAccount = selectedAccountId
    ? (categoryAccounts.find((acc) => acc.id === selectedAccountId) ?? null)
    : null;

  return {
    isBtl,
    mortgageAccounts,
    btlMortgageAccounts,
    rentalProperties,
    categoryAccounts,
    selectedMortgageRow,
    selectedAccount,
    propertyChoice,
    homeRow,
    homeAmbiguous,
    savedPropertyValue,
    mortgageSharePercent,
    homeSharePercent,
    mortgageType,
    storedPayment,
    currentMonthlyPayment,
    knownMonthlyPayment,
    pagePayment: storedPayment > 0 ? storedPayment : knownMonthlyPayment,
    missingMortgageDetails,
    isComplete: missingMortgageDetails.length === 0,
    partialFigures: partial.slice(0, 2),
    loanToValue: hasLtvData
      ? { percent: currentLtv, fractionDigits: ltvFractionDigits(currentLtv) }
      : null,
    loanToValueGap: hasLtvData
      ? null
      : homeAmbiguous
        ? isBtl
          ? "ambiguous-rental"
          : "ambiguous-home"
        : isBtl
          ? "no-property-value"
          : "no-home-value",
    selectedFixEnd,
    refinanceWarning,
    hasResidential,
    hasBtl,
    showCategoryTabs: hasResidential && hasBtl,
    noAccount,
    assumesNoMortgage: noAccount && !profile.hasMortgage,
    heroIsPayment: storedPayment > 0,
    heroSubline:
      fixEndText ?? (isBtl ? `Buy to let, ${typeText.toLowerCase()}` : `${typeText} mortgage`),
    jointBalance: isJointAccount(selectedAccount),
    homeEquity:
      savedPropertyValue > 0 && !homeAmbiguous
        ? {
            homeValue: savedPropertyValue,
            homeSharePercent,
            mortgageBalance: loanAmount,
            mortgageSharePercent,
          }
        : null,
    lastUpdated: mortgageLastUpdated({
      savedAt: input.savedAt ?? null,
      selectedAccountId,
      details,
      profileUpdatedAt: profile.updatedAt ?? null,
    }),
  };
}

/** The saved rows the mobile app reads, as the API returns them. */
export interface MortgagePageRows {
  accounts?: ReadonlyArray<RawAccount> | null;
  details?: ReadonlyArray<RawAccountDetail> | null;
  profile?: {
    hasMortgage?: boolean | null;
    housingStatus?: string | null;
    mortgageBalance?: number | null;
    updatedAt?: string | null;
  } | null;
  /** The day fix-end dates are measured from. */
  today: Date;
  /** The tab and mortgage the person picked on the page, or null for the opening view. */
  choice?: MortgageChoice | null;
  /** The last save made on the page, and the mortgage it was for. */
  lastSave?: { accountId: string | null; at: string } | null;
}

/** What the person picked on the page. Held by the page, never stored. */
export interface MortgageChoice {
  category: MortgageCategory;
  accountId: string | null;
}

/** The Mortgage page from the saved rows: the mortgage shown and its figures. */
export interface MortgagePageFromRows extends MortgagePage {
  category: MortgageCategory;
  selectedAccountId: string | null;
  loanAmount: number;
  interestRate: number;
  remainingTerm: number;
}

/**
 * The mortgage to show, read from the rows each time, so a choice never outlives its mortgage: one
 * deleted, closed or changed to the other kind gives way to the first of the shown kind. Only one
 * kind on record is always the one shown. With no choice, residential first; with no residential
 * mortgage on record but a buy-to-let one, buy to let.
 */
function shownMortgage(rows: MortgagePageRows): MortgageChoice {
  const accounts = (rows.accounts ?? []) as ReadonlyArray<MortgagePageRow>;
  const kinds = mortgageKinds(accounts, rows.profile);
  const only: MortgageCategory = kinds.hasResidential || !kinds.hasBtl ? "residential" : "btl";
  const category =
    rows.choice && kinds.hasResidential && kinds.hasBtl ? rows.choice.category : only;
  const ofKind = category === "btl" ? kinds.btlMortgageAccounts : kinds.mortgageAccounts;
  const withId = ofKind.filter((row) => !!row.id);
  const row = withId.find((r) => r.id === rows.choice?.accountId) ?? withId[0];
  return { category, accountId: row?.id ?? null };
}

/**
 * The one call the Mortgage page makes, on web and on the phone. Every figure is read from the
 * rows, so what was removed or changed elsewhere shows as soon as the rows are read again. An
 * unsaved figure is 0; only the first residential mortgage's balance falls back to the profile's.
 */
export function selectMortgagePageFromRows(rows: MortgagePageRows): MortgagePageFromRows {
  const accounts = Array.isArray(rows.accounts) ? [...rows.accounts] : [];
  const details = Array.isArray(rows.details) ? [...rows.details] : [];
  const profile = rows.profile ?? {};
  const { category, accountId } = shownMortgage(rows);
  const first = firstResidentialFigures(accounts, details, profile.mortgageBalance ?? 0);
  const figures = accountId
    ? mortgageAccountFigures(accounts, details, accountId)
    : { balance: 0, rate: 0, term: 0 };
  const shown = {
    category,
    selectedAccountId: accountId,
    loanAmount:
      category === "residential" && accountId === first.accountId
        ? first.loanAmount
        : figures.balance,
    interestRate: figures.rate,
    remainingTerm: figures.term,
  };
  return {
    ...selectMortgagePage({
      accounts: accounts as Array<MortgagePageRow>,
      details,
      profile,
      fixedRateEnds: selectFixedRateEnds(accounts, rows.today),
      savedAt: rows.lastSave?.accountId === accountId ? rows.lastSave.at : null,
      ...shown,
    }),
    ...shown,
  };
}

/** The rate change tool's comparison, or null until loan, rate and (repayment) term are known. */
export interface RateChange {
  rates: CompareMortgageRatesResult;
  /** The balance projected to a future fix end, or null when compared from today. */
  balanceAtFixEndGbp: number | null;
  /** The fix-end date compared from (ISO), or null. */
  fixEndDate: string | null;
}

/** The term the rate change compares over, in whole months: interest-only with none reads 12. */
export const rateChangeTermMonths = (
  termYears: number | null,
  mortgageType: RepaymentType,
): number =>
  termYears !== null && termYears > 0
    ? Math.round(termYears * 12)
    : mortgageType === "interest-only"
      ? 12
      : 0;

/**
 * Monthly payments at the rate, plus and minus the change in points (floored at 0%). With a future
 * fix end inside the term, the balance is projected to that date and compared from there.
 */
export function selectRateChange(input: {
  loanGbp: number | null;
  annualRatePct: number | null;
  termYears: number | null;
  deltaPct: number;
  mortgageType: RepaymentType;
  fixEnd: FixedRateEndFact | null;
  currentMonthlyPaymentGbp: number | null;
}): RateChange | null {
  const { loanGbp, annualRatePct, termYears, deltaPct, mortgageType, fixEnd } = input;
  const hasValidInputs =
    loanGbp !== null &&
    loanGbp > 0 &&
    annualRatePct !== null &&
    annualRatePct >= 0 &&
    (mortgageType === "interest-only" || (termYears !== null && termYears > 0));
  if (!hasValidInputs || loanGbp === null || annualRatePct === null) {
    return null;
  }
  const termMonths = rateChangeTermMonths(termYears, mortgageType);
  if (
    fixEnd &&
    !fixEnd.ended &&
    fixEnd.monthsRemaining > 0 &&
    termMonths > fixEnd.monthsRemaining
  ) {
    const fixResult = estimateMortgageAtFixEnd({
      balanceGbp: loanGbp,
      currentAnnualRatePct: annualRatePct,
      remainingTermMonths: termMonths,
      monthsUntilFixEnd: fixEnd.monthsRemaining,
      currentMonthlyPaymentGbp: input.currentMonthlyPaymentGbp,
      comparisonAnnualRatePct: annualRatePct,
      deltaPct,
      repaymentType: mortgageType,
    });
    return {
      rates: fixResult.rates,
      balanceAtFixEndGbp: fixResult.balanceAtFixEndGbp,
      fixEndDate: fixEnd.date,
    };
  }
  return {
    rates: compareMortgageRates({
      loanGbp,
      annualRatePct,
      termMonths,
      deltaPct,
      repaymentType: mortgageType,
    }),
    balanceAtFixEndGbp: null,
    fixEndDate: null,
  };
}

interface RoundedRateChange {
  base: number;
  higher: number;
  higherChange: number;
  lower: number;
  /** The fall, as a positive amount. */
  lowerChange: number;
  /** The lower rate gives exactly the same payment (no change to state). */
  lowerSame: boolean;
}

/** The rate change figures as shown, to the pound: each payment and each change. */
export function roundRateChange(rates: CompareMortgageRatesResult): RoundedRateChange {
  return {
    base: Math.round(rates.baseMonthlyPaymentGbp),
    higher: Math.round(rates.higherMonthlyPaymentGbp),
    higherChange: Math.round(rates.higherDeltaMonthlyGbp),
    lower: Math.round(rates.lowerMonthlyPaymentGbp),
    lowerChange: Math.abs(Math.round(rates.lowerDeltaMonthlyGbp)),
    lowerSame: rates.lowerDeltaMonthlyGbp === 0,
  };
}

/** The what-if's figures as its zone holds them: the saved ones, or what the person typed. */
export interface MortgageScenarioValues {
  loanAmount: number;
  interestRate: number;
  /** Years, possibly fractional (a stored term in months reads as 18.1666...). */
  remainingTerm: number;
  /** Extra paid each month on top of the scheduled payment. */
  overpayment: number;
}

interface ScenarioMonthlyPayment {
  payment: number;
  withOverpayment: number;
}

/**
 * The what-if's monthly payment at its figures, or 0 when one is missing, and that payment with
 * the overpayment on top: the zone's announcement says the second (E12 S11, moved from web's
 * Mortgage page so both apps add the same way).
 */
export function scenarioMonthlyPayment(
  values: MortgageScenarioValues,
  mortgageType: RepaymentType,
): ScenarioMonthlyPayment {
  const payment = monthlyMortgagePayment(
    values.loanAmount,
    values.interestRate,
    values.remainingTerm,
    mortgageType,
  );
  return { payment, withOverpayment: payment + values.overpayment };
}

/** One row of the overpay tool's yearly table: the balance owed at that point, whole pounds. */
export interface OverpaymentRow {
  /** Months from today: 0, 12, 24 and so on, then the end of the term. */
  monthIndex: number;
  /** The calendar year and month (1 to 12) of the point, counted from today's London month. */
  year: number;
  month: number;
  /** Without the overpayment. An interest-only loan stays at the whole loan to the end. */
  standard: number;
  /** With the overpayment. */
  overpay: number;
}

/** The overpay tool's figures: the engine's schedules, the payment with the extra and the table. */
export interface Overpayment {
  result: MortgageOverpaymentScheduleResult;
  /** The scheduled payment plus the overpayment. */
  paymentWithExtra: number;
  /** Interest saved, rounded as every long projection is (`roundEstimate`). */
  interestSavedEstimate: number;
  /** A row a year from today, and the end of the term when it falls part way through a year. */
  rows: Array<OverpaymentRow>;
}

/**
 * The overpay what-if from its figures, or null until balance, rate and term are all known (or the
 * engine has no scheduled payment). Scenario state only, never saved data. `today` dates the rows.
 */
export function selectOverpayment(
  values: MortgageScenarioValues,
  mortgageType: RepaymentType,
  today: Date,
): Overpayment | null {
  const { loanAmount, interestRate, remainingTerm, overpayment } = values;
  // Null until balance, rate and term are all above 0: the engine's own guard.
  const result = simulateMortgageOverpayment({
    loanAmount,
    annualRatePct: interestRate,
    termYears: remainingTerm,
    overpayment,
    mortgageType,
  });
  if (!result) {
    return null;
  }
  // Months are counted from today's London month, so a row never shifts with the phone's zone.
  const [startYear, startMonth] = getUkCalendarDateNumbers(today);
  const rowAt = (monthIndex: number): OverpaymentRow => {
    const count = startYear * 12 + (startMonth - 1) + monthIndex;
    return {
      monthIndex,
      year: Math.floor(count / 12),
      month: (count % 12) + 1,
      // Both schedules hold a balance for every month from 0 to the end of the term.
      standard: Math.round(result.standardBalances[monthIndex] ?? 0),
      overpay: Math.round(result.overpayBalances[monthIndex] ?? 0),
    };
  };
  const rows: Array<OverpaymentRow> = [];
  for (let monthIndex = 0; monthIndex <= result.totalMonths; monthIndex += 12) {
    rows.push(rowAt(monthIndex));
  }
  if (result.totalMonths % 12 !== 0) {
    const end = rowAt(result.totalMonths);
    if (rows.at(-1)?.year === end.year) {
      rows[rows.length - 1] = end;
    } else {
      rows.push(end);
    }
  }
  return {
    result,
    paymentWithExtra: result.monthlyScheduled + overpayment,
    interestSavedEstimate: roundEstimate(result.interestSaved),
    rows,
  };
}
