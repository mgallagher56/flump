/**
 * What the accounts list, an account's page and net worth history show (E12 S6, plan 9.9), built
 * from the saved rows exactly as web builds them: `buildAccountRows` and `AccountsGroupList`, the
 * account page's container and chart, and `buildSnapshotHistory`. Every figure comes from an
 * engine selector web calls too; this file picks rows, sorts and counts, and adds, subtracts,
 * flips and shares nothing.
 */
import { monthEnds } from "@flump/copy/historyOverTime";
import {
  accountCategory,
  categorizeAccountType,
  isOwedAccountType,
  netWorthChoicesAvailable,
  offersAnyNetWorthChoice,
  resolveAccountOwnership,
  resolveAccountSharePercent,
  resolveNetWorthScope,
  selectAccountBalance,
  selectAccountBalanceSeries,
  selectAccountChangeEffect,
  selectAccountDeltas,
  selectAccountGroups,
  selectChartScale,
  selectNetWorthHistoryChange,
  selectRecordedMonthComparison,
  selectSeriesChange,
} from "@flump/finance-engine/accounts";
import type {
  AccountSeriesPoint,
  ChartTick,
  NetWorthHistoryChange,
  NetWorthLeftOut,
  NetWorthPoint,
} from "@flump/finance-engine/accounts";
import {
  countsTowardNetWorth,
  isClosedAccount,
  nextCheckInDate,
} from "@flump/finance-engine/check-in";
import type { NetWorthBasis } from "@flump/finance-engine/check-in";
import type { NetWorthTotals, NetWorthTrend } from "@flump/finance-engine/net-worth";
import {
  formatSnapshotHistoryCsv,
  PortfolioSnapshot,
  selectDebtsOverTime,
  selectHoldingsOverTime,
  selectNetWorth,
  selectNetWorthTrend,
  selectSavedNetWorthSeries,
  holdPendingMonth,
  snapshotCsvFileName,
} from "@flump/finance-engine/net-worth";
import type {
  DebtsOverTime,
  HoldingsOverTime,
  SnapshotForecastInput,
} from "@flump/finance-engine/net-worth";
import { selectRecordedReturns } from "@flump/finance-engine/savings";
import type { RecordedReturnRow } from "@flump/finance-engine/savings";

/** An account as the app's loose read holds it: only `id`, `type` and `balance` are certain. */
export interface AppAccount {
  id: string;
  type: string;
  balance: number;
  name?: string;
  accountSubtype?: string | null;
  /** A savings or investment account marked as a child's money. */
  childMoney?: boolean | null;
  /** They already had it before they added it, so adding it is no change in net worth. */
  heldBefore?: boolean | null;
  ownership?: string | null;
  sharePercent?: number | null;
  /** A debt's APR, its monthly payment and a 0% deal's end: the paid-off-by month reads them. */
  interestRate?: number | null;
  monthlyContribution?: number | null;
  promoZeroPercentUntil?: string | null;
  /** The saved version, sent as `If-Match` with a balance update (E12 S8). */
  updatedAt?: string | null;
  /** The day the person closed it, "YYYY-MM-DD"; null or absent while it is open. */
  closedOn?: string | null;
  /** Set on an account a bank feeds, which closing is not offered on. */
  connectionId?: string | null;
}

/** A recorded month as the app's loose read holds it. */
export interface AppAccountMonth {
  accountId: string;
  year: number;
  month: number;
  value: number;
  source?: string | null;
}

/** One account in the list, as web's `AccountRow`. */
export interface AccountRow {
  id: string;
  name: string;
  type: string;
  accountSubtype: string | null;
  /** Marked as a child's money: listed apart, in none of the person's own totals. */
  childMoney: boolean;
  ownership: "sole" | "joint";
  sharePercent: number;
  /** The person's share, an amount owed as positive; undefined when no balance is known. */
  balance: number | undefined;
  /** Under what you owe but not borrowing: its balance is below zero to check (27 Nov 2026). */
  belowZeroToCheck?: true;
}

export interface AccountsList {
  netWorth: number;
  /** Everything owned that counts, from `selectNetWorth` (web's `totalOwn`). */
  totalOwn: number;
  /** Everything owed that counts (web's `totalOwe`). */
  totalOwe: number;
  /** The engine's workings for the three figures, from the same calculation (W5). */
  workings: NetWorthTotals["workings"];
  /**
   * The hero's trend bars, as Home's (web's Accounts loader builds the same): the recorded months
   * and today's figure when this month has no check-in yet. Null before the first recorded month.
   */
  trend: NetWorthTrend | null;
  /** What the basis line says is left out (the engine's own list). */
  leftOut: ReadonlyArray<NetWorthLeftOut>;
  /** A net worth choice applies to these accounts, so "Change what counts" is offered. */
  choicesAvailable: boolean;
  own: Array<AccountRow>;
  owe: Array<AccountRow>;
  notCounted: Array<AccountRow>;
  /** Accounts marked as a child's money, and their balances added up. */
  children: Array<AccountRow>;
  childrenTotal: number;
  /**
   * The same groups by kind alone, for Hide amounts (E12 S18 follow-up, 9 Dec 2026): a balance
   * below zero stays in its own kind's group, so where a row sits never gives its sign away.
   */
  byKind: { own: Array<AccountRow>; owe: Array<AccountRow> };
  /** A counted student loan under "What you owe": its footnote says it is counted. */
  countedStudentLoan: boolean;
  /** A student loan in "Not counted": the repayment facts under that group. */
  leftOutStudentLoan: boolean;
}

/** This account's recorded months, as web's loader and `buildAccountRows` pick them. */
const monthsOf = (id: string, details: ReadonlyArray<AppAccountMonth>) =>
  details.filter((d) => d.accountId === id);

const shareInput = (account: AppAccount) => ({
  name: account.name,
  type: account.type,
  accountSubtype: account.accountSubtype,
  ownership: account.ownership,
  sharePercent: account.sharePercent,
});

/** Web's `buildAccountRows`: one row per account, its balance from `selectAccountBalance`. */
function buildAccountRows(
  accounts: ReadonlyArray<AppAccount>,
  details: ReadonlyArray<AppAccountMonth>,
  currentMonth: string,
): Array<AccountRow> {
  return accounts.map((account) => {
    const { balance } = selectAccountBalance(account, monthsOf(account.id, details), currentMonth);
    return {
      id: account.id,
      name: account.name ?? "",
      type: account.type,
      accountSubtype: account.accountSubtype ?? null,
      childMoney: account.childMoney === true,
      ownership: resolveAccountOwnership(shareInput(account)),
      sharePercent: resolveAccountSharePercent(shareInput(account)),
      balance,
    };
  });
}

/**
 * The accounts list, as web's `AccountsContainer` and `AccountsGroupList` show it; null with no
 * accounts (the empty state, never £0).
 */
export function buildAccountsList(
  accounts: ReadonlyArray<AppAccount>,
  details: ReadonlyArray<AppAccountMonth>,
  basis: NetWorthBasis,
  currentMonth: string,
  closed: ReadonlyArray<AppAccount> = [],
): AccountsList | null {
  if (accounts.length === 0) {
    return null;
  }
  const totals = selectNetWorth(new PortfolioSnapshot([...accounts], [...details]), basis);
  const rows = buildAccountRows(accounts, details, currentMonth);
  const { own, owe, children, childrenTotal, notCounted } = selectAccountGroups(
    rows,
    totals.leftOut,
  );
  // Grouped with no balance, the shared rule groups by kind only (it reads the balance solely to
  // decide whether a row is overdrawn, pinned in finance-engine's account-balance.test.ts); each
  // row is then its own again. Hide amounts uses this (DECISIONS D8 addendum, 9 Dec 2026).
  const kindOnly = selectAccountGroups(
    rows.map((row) => ({
      row,
      type: row.type,
      childMoney: row.childMoney,
      balance: undefined,
    })),
    totals.leftOut,
  );
  const choices = netWorthChoicesAvailable(rows);
  return {
    netWorth: totals.netWorth,
    totalOwn: totals.totalAssets,
    totalOwe: totals.totalLiabilities,
    workings: totals.workings,
    trend: selectNetWorthTrend(
      // The closed ones too: the months before they closed keep what they held.
      selectSavedNetWorthSeries([...accounts, ...closed], details, currentMonth, basis),
      { now: { month: currentMonth, netWorth: totals.netWorth } },
    ),
    leftOut: totals.leftOut,
    choicesAvailable: offersAnyNetWorthChoice(choices),
    own,
    owe,
    notCounted,
    children,
    childrenTotal,
    byKind: { own: kindOnly.own.map((g) => g.row), owe: kindOnly.owe.map((g) => g.row) },
    countedStudentLoan: owe.some((row) => row.type === "Student Loan"),
    leftOutStudentLoan: notCounted.some((row) => row.type === "Student Loan"),
  };
}

/** One closed account in the list: no figure, since every one of them is £0. */
export interface ClosedAccountRow {
  id: string;
  name: string;
  type: string;
  /** "YYYY-MM-DD". */
  closedOn: string;
  /** Its version, so a change made elsewhere since is not written over. */
  updatedAt?: string | null;
}

export const buildClosedRows = (closed: ReadonlyArray<AppAccount>): Array<ClosedAccountRow> =>
  closed.map((account) => ({
    id: account.id,
    name: account.name ?? "",
    type: account.type,
    closedOn: account.closedOn ?? "",
    updatedAt: account.updatedAt,
  }));

/** One point of a drawn line: its height as a fraction of the plot, and whether it is carried. */
interface ChartPoint {
  /** 0 is the bottom of the plot, 1 the top (the engine's `selectChartScale`). */
  fraction: number;
  carried: boolean;
}

/** "YYYY-MM", whether a point holds it whole or as a year and a month number. */
const monthKeyOf = (p: { month: string } | { year: number; month: number }): string =>
  "year" in p ? `${p.year}-${String(p.month).padStart(2, "0")}` : p.month;

/** The first and last month's short names, under a line's two ends; none with no months. */
export const monthEndsOf = (
  series: ReadonlyArray<{ month: string } | { year: number; month: number }>,
): [string, string] | undefined => {
  const first = series[0];
  const last = series.at(-1);
  return first && last ? monthEnds(monthKeyOf(first), monthKeyOf(last)) : undefined;
};

export interface AccountDetail {
  account: AppAccount;
  /** The day it was closed, or null while it is open. */
  closedOn: string | null;
  name: string;
  /** Mortgages, loans, cards, overdrafts and student loans read "Amount owed". */
  owed: boolean;
  hero: ReturnType<typeof selectAccountBalance>["hero"];
  /** Marked as a child's money, so never in net worth. */
  childMoney: boolean;
  /** The net worth choices leave this account out. */
  notCounted: boolean;
  /** The recorded months web's empty state reads: none shows "No balance history yet". */
  hasMonths: boolean;
  /** How many monthly balances are recorded: the closed history's "4 months recorded". */
  recordedMonths: number;
  /** The chart's months, oldest first: the whole balance, a debt as the amount owed. */
  series: Array<AccountSeriesPoint>;
  chart: Array<ChartPoint>;
  chartTicks: Array<ChartTick>;
  /** The change from the first point to the last, whole pounds; null without two points. */
  change: number | null;
  firstMonth: string | null;
  endCarried: boolean;
  /** A month before the last has no balance recorded: it holds the one before it, with no dot. */
  missedMonths: boolean;
  recordedReturn: RecordedReturnRow | null;
  /** The Europe/London month, as numbers: the date line names a month of another year in full. */
  current: { month: number; year: number };
}

const monthKey = (point: { month: number; year: number }) =>
  `${point.year}-${String(point.month).padStart(2, "0")}`;

/** One account's page, as web's `AccountDetailContainer` and `AccountDetails`; null when not found. */
export function buildAccountDetail(
  id: string,
  accounts: ReadonlyArray<AppAccount>,
  details: ReadonlyArray<AppAccountMonth>,
  basis: NetWorthBasis,
  currentMonth: string,
): AccountDetail | null {
  const account = accounts.find((a) => a.id === id);
  if (!account) {
    return null;
  }
  const months = monthsOf(account.id, details);
  const { hero } = selectAccountBalance(account, months, currentMonth, {
    detailsAreThisAccounts: true,
  });
  const series = selectAccountBalanceSeries(account, months, currentMonth);
  const { fractions, ticks } = selectChartScale(series.map((p) => p.value));
  const first = series[0];
  return {
    account,
    closedOn: account.closedOn || null,
    name: account.name ?? "",
    owed: isOwedAccountType(account.type),
    hero,
    childMoney: accountCategory(account) === "childSavings",
    notCounted: !countsTowardNetWorth(accountCategory(account), basis),
    hasMonths: months.length > 0,
    recordedMonths: months.length,
    series,
    chart: series.map((p, i) => ({
      fraction: fractions[i] ?? 0.5,
      carried: p.carried === true || p.filled === true,
    })),
    chartTicks: ticks,
    change: selectSeriesChange(series),
    firstMonth: first ? monthKey(first) : null,
    endCarried: series.at(-1)?.carried === true,
    missedMonths: series.some((p) => p.filled === true),
    recordedReturn: selectRecordedReturns([account], months, currentMonth)[0] ?? null,
    current: { month: Number(currentMonth.slice(5, 7)), year: Number(currentMonth.slice(0, 4)) },
  };
}

/** One account's change between the last two recorded months, as web's `AccountChange`. */
interface AccountChange {
  accountId: string;
  name: string;
  isLiability: boolean;
  current: number;
  /** The change's effect on net worth (`selectAccountChangeEffect`). */
  effect: number;
  carried: boolean;
  currentSource: string | null;
}

export interface NetWorthHistory {
  hasAccounts: boolean;
  series: Array<NetWorthPoint>;
  /** Months with at least one recorded balance. */
  recordedMonths: number;
  /** Net worth against the last month recorded before this one, as on Home; null without one. */
  netWorthChange: NetWorthHistoryChange | null;
  /** The current month, "YYYY-MM". */
  currentMonth: string;
  /** The current month, named ("November"). */
  currentMonthName: string;
  /** This month's check-in is completed (web's `checkedIn`). */
  checkedIn: boolean;
  /** This month counts as recorded: checked in, or every open account has a figure. */
  currentMonthRecorded: boolean;
  /** What the figure leaves out, as one sentence's items (web's `basisText` input). */
  leftOut: ReadonlyArray<NetWorthLeftOut>;
  latestRecorded: NetWorthPoint | null;
  previousRecorded: NetWorthPoint | null;
  chart: Array<ChartPoint>;
  chartTicks: Array<ChartTick>;
  change: number | null;
  firstMonth: string | null;
  earlierCarried: boolean;
  endCarried: boolean;
  accountChanges: Array<AccountChange>;
  /** "YYYY-MM-DD", once this month's check-in is done; else null. */
  nextCheckIn: string | null;
  /**
   * Where the money is held and what is owed, month by month (E30 v2): the same series as the
   * chart, so every month adds up to its net worth.
   */
  holdings: HoldingsOverTime;
  debts: DebtsOverTime;
  /** Web's "Download spreadsheet": the engine's file name and CSV of the charted months. */
  spreadsheet: { fileName: string; content: string };
  /**
   * What recorded against estimate hands the engine (E30 v2 V4): each account with its
   * saved rate and monthly amount, the months, the basis and what it leaves out.
   */
  forecastInput: Omit<SnapshotForecastInput, "startMonth">;
}

/** Fewest recorded months for the net worth chart (web's `MIN_CHART_MONTHS`). */
export const MIN_CHART_MONTHS = 3;

/** Net worth history, as web's `buildSnapshotHistory` and `SnapshotHistoryPage`. */
export function buildNetWorthHistory(input: {
  accounts: ReadonlyArray<AppAccount>;
  details: ReadonlyArray<AppAccountMonth>;
  basis: NetWorthBasis;
  currentMonth: string;
  today: string;
  checkInDay: number | null;
  latestCompletedMonth: string | null;
}): NetWorthHistory {
  const { accounts, details, basis, currentMonth } = input;
  const names = new Map(accounts.map((a) => [a.id.toLowerCase(), a.name ?? ""]));
  const checkedIn = !!input.latestCompletedMonth && input.latestCompletedMonth >= currentMonth;
  const series = holdPendingMonth(
    selectSavedNetWorthSeries(accounts, details, currentMonth, basis),
    { accounts, details, currentMonth, checkedIn },
  );
  const recorded = series.filter((p) => !p.allCarried);
  const latestRecorded = recorded.at(-1) ?? null;
  const previousRecorded = recorded.at(-2) ?? null;
  const { currentMonth: current, currentMonthRecorded } = selectRecordedMonthComparison(
    series,
    currentMonth,
  );
  const sourceAt = (accountId: string, month: string): string | null => {
    const [y, m] = month.split("-").map(Number);
    const row = details.find(
      (d) =>
        d.accountId.toLowerCase() === accountId && Number(d.year) === y && Number(d.month) === m,
    );
    return row?.source === "calculated" || row?.source === "confirmed" ? row.source : null;
  };
  const accountChanges: Array<AccountChange> =
    latestRecorded && previousRecorded
      ? selectAccountDeltas(previousRecorded, latestRecorded)
          .map((d) => {
            const a = latestRecorded.accounts.find((x) => x.accountId === d.accountId);
            const isLiability = a?.isLiability ?? false;
            return {
              accountId: d.accountId,
              name: String(names.get(d.accountId) || "Account"),
              isLiability,
              current: d.current,
              effect: selectAccountChangeEffect(d.change, isLiability),
              carried: a?.carried ?? false,
              currentSource: a?.carried ? null : sourceAt(d.accountId, latestRecorded.month),
            };
          })
          // What you own first, then what you owe, each by name: the Accounts page grouping.
          .sort(
            (x, y) =>
              Number(x.isLiability) - Number(y.isLiability) ||
              x.name.localeCompare(y.name, "en-GB") ||
              x.accountId.localeCompare(y.accountId),
          )
      : [];
  const { fractions, ticks } = selectChartScale(series.map((p) => p.netWorth));
  const end = series.at(-1);
  const endCarried = end?.month === currentMonth && end.allCarried;
  const leftOut = resolveNetWorthScope(accounts, basis).leftOut;
  return {
    hasAccounts: accounts.some((account) => !isClosedAccount(account)),
    series,
    recordedMonths: recorded.length,
    netWorthChange: selectNetWorthHistoryChange(series, currentMonth, leftOut),
    currentMonth,
    currentMonthName: current.name,
    checkedIn,
    currentMonthRecorded,
    leftOut,
    latestRecorded,
    previousRecorded,
    chart: series.map((p, i) => ({ fraction: fractions[i] ?? 0.5, carried: p.allCarried })),
    chartTicks: ticks,
    change: selectSeriesChange(series.map((p) => ({ value: p.netWorth }))),
    firstMonth: series[0]?.month ?? null,
    earlierCarried: series.slice(0, endCarried ? -1 : undefined).some((p) => p.allCarried),
    endCarried,
    accountChanges,
    nextCheckIn: checkedIn
      ? nextCheckInDate({
          today: input.today,
          checkInDay: input.checkInDay,
          lastRecordedMonth: currentMonth,
        })
      : null,
    holdings: selectHoldingsOverTime(series, accounts, leftOut),
    debts: selectDebtsOverTime(series, accounts, leftOut),
    spreadsheet: {
      fileName: snapshotCsvFileName(input.today),
      content: formatSnapshotHistoryCsv(series, accounts, currentMonth),
    },
    forecastInput: { accounts, details, currentMonth, checkedIn, basis, leftOut },
  };
}
