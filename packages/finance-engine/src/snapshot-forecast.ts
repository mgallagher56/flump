import { accountCategory } from "./account-category.js";
import type { AccountCategory } from "./account-category.js";
import {
  addCheckInMonths,
  holdPendingMonth,
  monthsBetween,
  selectRecordedNetWorthSeries,
} from "./check-in.js";
import type { AccountDetailInput, CheckInAccountInput, CheckInMonth } from "./check-in.js";
import { isClosedAccount } from "./closed-accounts.js";
import type { FigureWorking, FigureWorkingPart } from "./figure-working.js";
import { applyAccountShare } from "./joint-share.js";
import { amortiseOneMonth } from "./mortgage.js";
import { netWorthLeftOutNote } from "./net-worth-basis.js";
import type { NetWorthBasis, NetWorthLeftOut } from "./net-worth-basis.js";
import { monthlyRateFromAer } from "./savings-interest.js";
import type { NetWorthPoint } from "./snapshots.js";

/**
 * Recorded net worth against an estimate from saved account details (E30 v2 V4, owner decision
 * 4 December 2026).
 *
 * From a recorded month, every account is carried forward month by month with its SAVED interest
 * rate and monthly amount: savings, investments and pensions grow at the rate (an annual rate,
 * compounded monthly as `savings-interest.ts` does) with the monthly saving added at each month's
 * end; loans, cards, overdrafts and mortgages take one month of interest and one payment
 * (`amortiseOneMonth`, the step `calculateCheckInBalance` uses). Every other account stays flat:
 * one with no saved rate or monthly amount, a debt with a rate but no payment, savings below zero,
 * and types the estimate neither grows nor pays down (current accounts, student loans, property).
 *
 * - Read-time only. Nothing is stored and no assumption is ever recalibrated from the history
 *   (plan D10): today's saved rates are used for past months too, and the page says so.
 * - Values come from `selectRecordedNetWorthSeries`: recorded rows only, with joint shares and the
 *   net worth basis applied as in the saved series; a saved monthly amount counts at the same share.
 *   Saved balances (`account.balance`) are never read, so a month with only some accounts recorded
 *   (the current month too) carries the others' last recorded values, and an account with no
 *   recorded row never joins.
 * - The estimate runs to the latest month with a recorded row, up to the current month. A month
 *   with no row has no recorded figure.
 * - An account first recorded after the start month joins the estimate at its first recorded
 *   value, so both lines step by the same amount and the difference is unaffected.
 * - The difference is recorded minus estimate; it is worded as above or below the
 *   estimate, never graded (R1).
 */

export interface SnapshotForecastMonth {
  /** "YYYY-MM". */
  month: CheckInMonth;
  /** The estimate for the month, rounded to the penny. */
  projected: number;
  /** The recorded net worth, or null for a month with no check-in (carried). */
  recorded: number | null;
  /** Recorded minus estimate, rounded to the penny (never -0); null when not recorded. */
  difference: number | null;
}

export interface SnapshotForecastDifference {
  month: CheckInMonth;
  recorded: number;
  projected: number;
  /** Recorded minus estimate, rounded to the penny. */
  difference: number;
  /** The size of the difference, whichever side is higher. */
  size: number;
  /** Explained-figure working for `size`, from this same run. */
  working: FigureWorking;
}

export interface SnapshotForecast {
  startMonth: CheckInMonth;
  /** Recorded months the estimate can start from (each has a later recorded month), oldest first. */
  startMonths: Array<CheckInMonth>;
  /** Every month from `startMonth` to the latest recorded month, oldest first. */
  months: Array<SnapshotForecastMonth>;
  /** The latest recorded month set against its estimate. */
  latest: SnapshotForecastDifference;
  /** Accounts carried forward with a saved rate or monthly amount. */
  accountsProjected: number;
  /** Accounts that stay flat: the estimate has no saved rate or monthly amount it can use. */
  accountsFlat: number;
  /** Accounts first seen after `startMonth`, which join the estimate at their first value. */
  accountsAddedLater: number;
}

export interface SnapshotForecastInput {
  accounts: ReadonlyArray<CheckInAccountInput>;
  details: ReadonlyArray<AccountDetailInput>;
  /** The current Europe/London month, "YYYY-MM". */
  currentMonth: CheckInMonth;
  basis: NetWorthBasis;
  /** Whether this month's check-in is completed (`holdPendingMonth`). True when left out. */
  checkedIn?: boolean;
  /** The month the user picked; the default (`defaultForecastStartMonth`) when not one of the options. */
  startMonth?: CheckInMonth | null;
  /** What the basis leaves out (`resolveNetWorthScope`), named in the working's notes. */
  leftOut: ReadonlyArray<NetWorthLeftOut>;
}

/** How far back the default start month reaches. */
export const FORECAST_DEFAULT_LOOKBACK_MONTHS = 12;

const GROWING: ReadonlySet<AccountCategory> = new Set(["savings", "investments", "pensions"]);
const AMORTISING: ReadonlySet<AccountCategory> = new Set(["debt", "mortgages"]);

const round2 = (n: number): number => Math.round(n * 100) / 100;

const toNumber = (value: unknown): number | null => {
  // `Number` reads null and "" as 0, so they are "not set" here; undefined gives NaN below.
  if (value === null || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** "November 2026". */
function monthName(month: CheckInMonth): string {
  const [year, m] = month.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year ?? 1970, (m ?? 1) - 1, 1)));
}

/**
 * The default start month: the earliest start month no more than 12 months before the current
 * month, so a long history compares about the last year; the latest start month when every one is
 * older. Null with no start months.
 */
export function defaultForecastStartMonth(
  startMonths: ReadonlyArray<CheckInMonth>,
  currentMonth: CheckInMonth,
): CheckInMonth | null {
  const earliest = addCheckInMonths(currentMonth, -FORECAST_DEFAULT_LOOKBACK_MONTHS);
  return startMonths.find((m) => monthsBetween(earliest, m) >= 0) ?? startMonths.at(-1) ?? null;
}

type Step = "grow" | "amortise" | "flat";

interface Projected {
  value: number;
  isLiability: boolean;
  step: Step;
  /** Monthly growth as a fraction (grow) or the yearly rate in percent (amortise). */
  rate: number;
  /** The monthly amount at the user's share. */
  monthly: number;
}

interface AccountTerms {
  category: AccountCategory;
  rate: number | null;
  monthly: number;
}

/** An account the series holds is always in `accounts`; this stands in for none, and is flat. */
const NO_TERMS: AccountTerms = { category: "other", rate: null, monthly: 0 };

function termsFor(account: CheckInAccountInput): AccountTerms {
  return {
    category: accountCategory(account),
    rate: toNumber(account.interestRate),
    monthly: applyAccountShare(toNumber(account.monthlyContribution) ?? 0, {
      type: account.type,
      name: account.name,
      ownership: account.ownership,
      sharePercent: account.sharePercent,
    }),
  };
}

function startProjection(value: number, isLiability: boolean, terms: AccountTerms): Projected {
  const flat: Projected = { value, isLiability, step: "flat", rate: 0, monthly: 0 };
  const { category, rate, monthly } = terms;
  if (isLiability) {
    // As `calculateCheckInBalance`: both a rate (0 or more) and a payment above 0, or no guess.
    return AMORTISING.has(category) && rate !== null && rate >= 0 && monthly > 0
      ? { value, isLiability, step: "amortise", rate, monthly }
      : flat;
  }
  const growth = monthlyRateFromAer(rate ?? 0);
  const saving = Math.max(0, monthly);
  return GROWING.has(category) && value >= 0 && (growth > 0 || saving > 0)
    ? { value, isLiability, step: "grow", rate: growth, monthly: saving }
    : flat;
}

function stepMonth(p: Projected): void {
  if (p.step === "grow") {
    p.value = p.value * (1 + p.rate) + p.monthly;
  } else if (p.step === "amortise") {
    p.value = amortiseOneMonth(p.value, p.rate / 100 / 12, p.monthly).balanceGbp;
  }
}

function netOf(projected: ReadonlyMap<string, Projected>): number {
  let total = 0;
  for (const p of projected.values()) {
    total += p.isLiability ? -p.value : p.value;
  }
  return round2(total) || 0;
}

/**
 * The working for the size of the difference: the higher figure less the lower one, so the sum
 * reads the same whichever is higher (R1). A figure below zero is written as how far below zero it
 * was: added when only the lower one is below zero, and the two sizes swapped when both are.
 */
export function forecastDifferenceParts(
  recorded: { amount: number; label: string },
  projected: { amount: number; label: string },
): Array<FigureWorkingPart> {
  const [high, low] =
    recorded.amount >= projected.amount ? [recorded, projected] : [projected, recorded];
  if (low.amount >= 0) {
    return [
      { labelKey: "higher", label: high.label, sign: "+", amount: high.amount },
      { labelKey: "lower", label: low.label, sign: "-", amount: low.amount },
    ];
  }
  const lowBelow = `${low.label} (below zero)`;
  if (high.amount >= 0) {
    return [
      { labelKey: "higher", label: high.label, sign: "+", amount: high.amount },
      { labelKey: "lower", label: lowBelow, sign: "+", amount: -low.amount },
    ];
  }
  return [
    { labelKey: "lower", label: lowBelow, sign: "+", amount: -low.amount },
    { labelKey: "higher", label: `${high.label} (below zero)`, sign: "-", amount: -high.amount },
  ];
}

/**
 * "1 account stays flat because the estimate has no saved rate or payment it can use for it."
 * Covers every flat case: nothing saved, a type the estimate does not step, a debt with no
 * payment, savings below zero. Empty with none.
 */
export function forecastFlatSentence(count: number): string {
  if (count <= 0) {
    return "";
  }
  return count === 1
    ? "1 account stays flat because the estimate has no saved rate or payment it can use for it."
    : `${count} accounts stay flat because the estimate has no saved rate or payment it can use for them.`;
}

/**
 * "1 account you have closed stays in the estimate, as its money may now be in another account."
 * Empty with none.
 */
function forecastClosedSentence(count: number): string {
  return count === 1
    ? "1 account you have closed stays in the estimate, as its money may now be in another account."
    : `${count} accounts you have closed stay in the estimate, as their money may now be in other accounts.`;
}

/** The same for debts, which paying off closes: no money moved to another account. */
function forecastClosedDebtSentence(count: number): string {
  return count === 1
    ? "1 debt you have closed stays in the estimate at what you owed when it started, as its payment is no longer saved."
    : `${count} debts you have closed stay in the estimate at what you owed when it started, as their payments are no longer saved.`;
}

/**
 * "Both lines step by an account's balance when it is first recorded, so the difference does not
 * change." Empty with no account first recorded after the start month.
 */
export function forecastAddedLaterSentence(count: number): string {
  return count > 0
    ? "Both lines step by an account's balance when it is first recorded, so the difference does not change."
    : "";
}

/**
 * Recorded net worth against the estimate from saved rates and monthly amounts. Null with fewer
 * than two recorded months up to `currentMonth`: there is nothing to set an estimate against.
 */
export function selectSnapshotForecast(input: SnapshotForecastInput): SnapshotForecast | null {
  const { accounts, details, currentMonth, basis, leftOut } = input;
  const series = holdPendingMonth(
    selectRecordedNetWorthSeries(accounts, details, currentMonth, basis),
    currentMonth,
    input.checkedIn ?? true,
  );
  const upToNow = series.filter((p) => monthsBetween(p.month, currentMonth) >= 0);
  const recorded = upToNow.filter((p) => !p.allCarried).map((p) => p.month);
  const startMonths = recorded.slice(0, -1);
  const fallback = defaultForecastStartMonth(startMonths, currentMonth);
  if (fallback === null) {
    return null;
  }
  // A start month means at least two recorded months, so the last one is always there.
  const lastRecorded = recorded.at(-1) ?? fallback;
  const startMonth =
    input.startMonth && startMonths.includes(input.startMonth) ? input.startMonth : fallback;

  const terms = new Map<string, AccountTerms>();
  for (const a of accounts) {
    terms.set(String(a.id ?? "").toLowerCase(), termsFor(a));
  }

  const span: Array<NetWorthPoint> = upToNow.filter(
    (p) => monthsBetween(startMonth, p.month) >= 0 && monthsBetween(p.month, lastRecorded) >= 0,
  );
  const projected = new Map<string, Projected>();
  let accountsAddedLater = 0;
  // Set on every month; the span ends on the latest recorded month, so the last one set is it.
  let latestProjected = 0;
  let latestRecorded = 0;
  const months: Array<SnapshotForecastMonth> = span.map((point, i) => {
    // One month on for every account already in (none in the start month).
    for (const p of projected.values()) {
      stepMonth(p);
    }
    for (const a of point.accounts) {
      if (!projected.has(a.accountId)) {
        projected.set(
          a.accountId,
          startProjection(a.value, a.isLiability, terms.get(a.accountId) ?? NO_TERMS),
        );
        if (i > 0) {
          accountsAddedLater += 1;
        }
      }
    }
    latestProjected = netOf(projected);
    latestRecorded = point.netWorth;
    const recordedNet = point.allCarried ? null : point.netWorth;
    return {
      month: point.month,
      projected: latestProjected,
      recorded: recordedNet,
      difference: recordedNet === null ? null : round2(recordedNet - latestProjected) || 0,
    };
  });

  let accountsFlat = 0;
  for (const p of projected.values()) {
    if (p.step === "flat") {
      accountsFlat += 1;
    }
  }
  const accountsProjected = projected.size - accountsFlat;

  const difference = round2(latestRecorded - latestProjected) || 0;
  const size = Math.abs(difference);
  const name = monthName(lastRecorded);
  // Kept in, not dropped: its money has most often moved to another account of the person's, and
  // taking it out would read as net worth lost against the estimate. A debt stays as it started:
  // closing it cleared the payment the estimate would have made.
  const closed = accounts.flatMap((a) => {
    const p = isClosedAccount(a) ? projected.get(String(a.id ?? "").toLowerCase()) : undefined;
    return p ? [p] : [];
  });
  const debtsClosed = closed.filter((p) => p.isLiability).length;
  const accountsClosed = closed.length - debtsClosed;
  const notes = [
    `The estimate starts from your recorded net worth in ${monthName(startMonth)}. It uses today's saved rates and payments for every month since.`,
  ];
  if (accountsFlat > 0) {
    notes.push(forecastFlatSentence(accountsFlat));
  }
  if (accountsAddedLater > 0) {
    notes.push(
      accountsAddedLater === 1
        ? "1 account first recorded later joins the estimate at its first balance."
        : `${accountsAddedLater} accounts first recorded later join the estimate at their first balance.`,
    );
  }
  if (accountsClosed > 0) {
    notes.push(forecastClosedSentence(accountsClosed));
  }
  if (debtsClosed > 0) {
    notes.push(forecastClosedDebtSentence(debtsClosed));
  }
  const leftOutNote = netWorthLeftOutNote(leftOut);
  if (leftOutNote) {
    notes.push(leftOutNote);
  }

  return {
    startMonth,
    startMonths,
    months,
    latest: {
      month: lastRecorded,
      recorded: latestRecorded,
      projected: latestProjected,
      difference,
      size,
      working: {
        kind: "sum",
        figureLabel: "difference from the estimate",
        parts: forecastDifferenceParts(
          { amount: latestRecorded, label: `recorded in ${name}` },
          { amount: latestProjected, label: `estimate for ${name}` },
        ),
        total: size,
        notes,
      },
    },
    accountsProjected,
    accountsFlat,
    accountsAddedLater,
  };
}
