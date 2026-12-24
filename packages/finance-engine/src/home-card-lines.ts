import { accountCategory } from "./account-category.js";
import { startProjection, stepMonth, termsFor } from "./account-projection.js";
import type { Projected } from "./account-projection.js";
import { selectPanelRange } from "./chart-panels.js";
import {
  addCheckInMonths,
  hasSavedBalance,
  monthsBetween,
  selectRecordedNetWorthSeries,
} from "./check-in.js";
import type { AccountDetailInput, CheckInAccountInput, CheckInMonth } from "./check-in.js";
import { isClosedAccount } from "./closed-accounts.js";
import { calculateDebtSchedule, normalizeDebtItem } from "./debt-payoff.js";
import { NET_WORTH_BASIS_WITH_PENSION } from "./net-worth-basis.js";
import type { DebtItem } from "./types.js";

/** The Home cards that draw a line. Budget and Self Assessment keep no monthly record. */
export type HomeCardLineKey = "debt" | "mortgage" | "savings" | "pension";

/** The most months drawn each side of now. */
export const HOME_CARD_LINE_MONTHS = 12;

const MIN_SPAN_SHARE = 0.25;

/** A month's total, and its place in the plot: `x` from 0 (left) to 1, `y` from 0 (bottom) to 1. */
export interface HomeCardLinePoint {
  month: CheckInMonth;
  value: number;
  x: number;
  y: number;
}

export interface HomeCardLine {
  /** Recorded months, oldest first, ending on this month's saved balances. One point: no history. */
  recorded: Array<HomeCardLinePoint>;
  /** This month and the 12 after it, or null when nothing saved gives an estimate. */
  estimate: Array<HomeCardLinePoint> | null;
  /** This month's check-in is done. False draws an open dot. */
  checkedIn: boolean;
  /** What the estimate pays in, or pays off, each month. 0 without one. */
  monthly: number;
  /** Accounts the estimate leaves at today's balance: nothing saved to work from. */
  accountsFlat: number;
  /** Interest-only mortgages, which the estimate also leaves at today's balance. */
  interestOnly: number;
  /** A saved rate adds growth to the estimate. False: it only adds what is paid in. */
  growth: boolean;
}

export type HomeCardLines = Record<HomeCardLineKey, HomeCardLine | null>;

/** The account fields the lines read. */
export interface HomeCardLineAccount extends CheckInAccountInput {
  /** Pension pots: false is a past pot, with nothing more paid in. */
  isCurrent?: boolean | null;
  /** Mortgages: an interest-only balance stays where it is. */
  repaymentType?: string | null;
}

export interface HomeCardLinesInput {
  /** Every account, closed ones too: they count in the months before they closed. */
  accounts: ReadonlyArray<HomeCardLineAccount>;
  details: ReadonlyArray<AccountDetailInput>;
  /** The current Europe/London month, "YYYY-MM". */
  currentMonth: CheckInMonth;
  checkedIn: boolean;
  /** The debts behind the debt-free date, or empty when the card has no date to show. */
  debts: ReadonlyArray<DebtItem>;
  /** The date the debt-free date is worked out from. */
  asOf: Date;
  /** Paid into a workplace pension from pay each month, employer included. */
  workplacePensionMonthly: number;
}

interface MonthTotal {
  month: CheckInMonth;
  value: number;
}

interface Estimate {
  values: Array<number>;
  monthly: number;
  accountsFlat: number;
  interestOnly: number;
  growth: boolean;
}

const round2 = (n: number): number => Math.round(n * 100) / 100 || 0;

const idOf = (account: HomeCardLineAccount): string => String(account.id ?? "").toLowerCase();

function cardOf(account: HomeCardLineAccount): HomeCardLineKey | null {
  switch (accountCategory(account)) {
    case "debt":
      return "debt";
    case "mortgages":
      return "mortgage";
    case "savings":
    case "investments":
      return "savings";
    case "pensions":
      return "pension";
    default:
      return null;
  }
}

function withSavedBalances(input: HomeCardLinesInput): Array<AccountDetailInput> {
  const [year, month] = input.currentMonth.split("-").map(Number);
  const recordedNow = new Set(
    input.details
      .filter((d) => Number(d.year) === year && Number(d.month) === month)
      .map((d) => String(d.accountId ?? d.account_id ?? "").toLowerCase()),
  );
  const saved = input.accounts
    .filter(
      (a) => a.id && !isClosedAccount(a) && hasSavedBalance(a.balance) && !recordedNow.has(idOf(a)),
    )
    .map((a) => ({ accountId: a.id, year, month, value: a.balance }));
  return [...input.details, ...saved];
}

const isInterestOnlyMortgage = (account: HomeCardLineAccount | undefined): boolean =>
  account !== undefined &&
  cardOf(account) === "mortgage" &&
  account.repaymentType === "interest-only";

function projectionFor(account: HomeCardLineAccount, value: number): Projected {
  const key = cardOf(account);
  const terms = termsFor(account);
  if (isInterestOnlyMortgage(account)) {
    return { value, isLiability: true, step: "flat", rate: 0, monthly: 0 };
  }
  const paidIn = key === "pension" && account.isCurrent === false ? 0 : terms.monthly;
  return startProjection(value, key === "mortgage", { ...terms, monthly: paidIn });
}

function accountsEstimate(
  held: ReadonlyArray<{ account: HomeCardLineAccount; value: number }>,
  extraMonthly: number,
): Estimate | null {
  const projected = held.map(({ account, value }) => projectionFor(account, value));
  if (projected.every((p) => p.step === "flat") && extraMonthly <= 0) {
    return null;
  }
  const accountsFlat = projected.filter(
    (p, i) =>
      p.step === "flat" &&
      !isInterestOnlyMortgage(held[i]?.account) &&
      !(extraMonthly > 0 && held[i]?.account.isCurrent !== false),
  ).length;
  const growth = projected.some((p) => p.step === "grow" && p.rate > 0);
  const values: Array<number> = [];
  for (let n = 1; n <= HOME_CARD_LINE_MONTHS; n++) {
    for (const p of projected) {
      stepMonth(p);
    }
    values.push(round2(projected.reduce((sum, p) => sum + p.value, extraMonthly * n)));
  }
  return {
    values,
    monthly: round2(projected.reduce((sum, p) => sum + p.monthly, extraMonthly)),
    accountsFlat,
    interestOnly: held.filter(({ account }) => isInterestOnlyMortgage(account)).length,
    growth,
  };
}

function debtEstimate(debts: ReadonlyArray<DebtItem>, asOf: Date): Estimate | null {
  if (!debts.some((d) => (d.balance ?? 0) > 0)) {
    return null;
  }
  const { schedule } = calculateDebtSchedule(
    debts.map((d) => normalizeDebtItem(d)),
    0,
    "AVALANCHE",
    { referenceDate: asOf, maxMonths: HOME_CARD_LINE_MONTHS },
  );
  return {
    values: Array.from(
      { length: HOME_CARD_LINE_MONTHS },
      (_, i) => schedule[i]?.remainingDebtGbp ?? 0,
    ),
    monthly: round2(debts.reduce((sum, d) => sum + (d.minimumPayment ?? 0), 0)),
    accountsFlat: 0,
    interestOnly: 0,
    growth: false,
  };
}

function rangeFor(key: HomeCardLineKey, values: ReadonlyArray<number>) {
  return key === "debt"
    ? { low: 0, high: Math.max(1, ...values) }
    : selectPanelRange(values, MIN_SPAN_SHARE);
}

function drawLine(
  key: HomeCardLineKey,
  recorded: ReadonlyArray<MonthTotal>,
  estimate: Estimate | null,
  checkedIn: boolean,
): HomeCardLine | null {
  const now = recorded.at(-1);
  if (!now || (recorded.length === 1 && !estimate)) {
    return null;
  }
  const ahead: Array<MonthTotal> = estimate
    ? [
        now,
        ...estimate.values.map((value, i) => ({
          month: addCheckInMonths(now.month, i + 1),
          value,
        })),
      ]
    : [];
  const { low, high } = rangeFor(
    key,
    [...recorded, ...ahead].map((p) => p.value),
  );
  const span = recorded.length - 1 + (estimate ? HOME_CARD_LINE_MONTHS : 0);
  const place =
    (from: number) =>
    (p: MonthTotal, i: number): HomeCardLinePoint => ({
      ...p,
      x: (from + i) / span,
      y: (p.value - low) / (high - low),
    });
  return {
    recorded: recorded.map(place(0)),
    estimate: estimate ? ahead.map(place(recorded.length - 1)) : null,
    checkedIn,
    monthly: estimate?.monthly ?? 0,
    accountsFlat: estimate?.accountsFlat ?? 0,
    interestOnly: estimate?.interestOnly ?? 0,
    growth: estimate?.growth ?? false,
  };
}

/** Each Home card's total by month: up to 12 recorded months, and an estimate for the next 12. */
export function selectHomeCardLines(input: HomeCardLinesInput): HomeCardLines {
  const { currentMonth } = input;
  const earliest = addCheckInMonths(currentMonth, -HOME_CARD_LINE_MONTHS);
  const accounts = new Map(input.accounts.map((a) => [idOf(a), a]));
  const months = selectRecordedNetWorthSeries(
    input.accounts,
    withSavedBalances(input),
    currentMonth,
    NET_WORTH_BASIS_WITH_PENSION,
  )
    .filter(
      (p) => monthsBetween(earliest, p.month) >= 0 && monthsBetween(p.month, currentMonth) >= 0,
    )
    .map((p) => ({
      month: p.month,
      held: p.accounts.flatMap(({ accountId, value, carried }) => {
        const account = accounts.get(accountId);
        return account ? [{ account, value, carried, key: cardOf(account) }] : [];
      }),
    }));

  const lineFor = (key: HomeCardLineKey): HomeCardLine | null => {
    const totals = months.map(({ month, held }) => {
      const own = held.filter((h) => h.key === key);
      return {
        month,
        value: round2(own.reduce((sum, h) => sum + h.value, 0)),
        recorded: own.some((h) => !h.carried),
      };
    });
    const first = totals.findIndex((t) => t.recorded);
    if (first === -1) {
      return null;
    }
    const open = (months.at(-1)?.held ?? []).filter(
      (h) => h.key === key && !isClosedAccount(h.account),
    );
    const hasCurrentPot = open.some((h) => h.account.isCurrent !== false);
    const estimate =
      key === "debt"
        ? debtEstimate(input.debts, input.asOf)
        : accountsEstimate(
            open,
            key === "pension" && hasCurrentPot ? Math.max(0, input.workplacePensionMonthly) : 0,
          );
    return drawLine(
      key,
      totals.slice(first).map(({ month, value }) => ({ month, value })),
      estimate,
      input.checkedIn,
    );
  };

  return {
    debt: lineFor("debt"),
    mortgage: lineFor("mortgage"),
    savings: lineFor("savings"),
    pension: lineFor("pension"),
  };
}
