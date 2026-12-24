import { accountCategory, categorizeAccountType, isLiabilityCategory } from "./account-category.js";
import type { AccountCategory } from "./account-category.js";
import { closedMonthOf, isClosedAccount } from "./closed-accounts.js";
import type { AccountOwnership } from "./joint-share.js";
import { CHECK_IN_MONTH_RE, monthsBetween } from "./month-keys.js";
import type { CheckInMonth } from "./month-keys.js";
import { projectAmortisedBalance } from "./mortgage.js";
import { countsTowardNetWorth } from "./net-worth-basis.js";
import type { NetWorthBasis } from "./net-worth-basis.js";
import { selectNetWorthSeries } from "./snapshots.js";
import type { NetWorthPoint, SnapshotRow } from "./snapshots.js";

/**
 * The monthly check-in's shared rules (R2-5): used by the web check-in, the backend's check of a
 * `calculated` value, and later the mobile app, so all three agree to the penny. Everything here
 * is pure and returns data: the steps, their order, the calculated figure, the answers, the
 * `PUT /snapshots/:month` payloads and the summary. Wording is the caller's job.
 */

export type { CheckInMonth } from "./month-keys.js";
export { monthsBetween } from "./month-keys.js";

/** Account types whose balance can be worked out from a rate and a regular payment. */
export const CALCULABLE_ACCOUNT_TYPES: ReadonlyArray<string> = ["Mortgage", "Loan"];

export interface CalculatedBalanceInput {
  /** The stored account type, for example "Mortgage". */
  type: string | null | undefined;
  /** Yearly rate in percent. */
  interestRate: number | string | null | undefined;
  /** The regular monthly payment (the account's `monthlyContribution`). */
  monthlyPayment: number | string | null | undefined;
  /** The latest recorded figure before `month`, signed or not (the amount owed is used). */
  base: { value: number; month: CheckInMonth } | null;
  /** The month being checked in. */
  month: CheckInMonth;
  /**
   * The account's saved (current) balance, signed or not. When given and it differs from `base`
   * (the user edited the balance after the latest record), no figure is calculated: the check-in
   * never proposes a figure older than the one the user last gave (coordinator ruling (b)).
   */
  savedBalance?: number | string | null;
}

export interface CalculatedBalance {
  /** The balance owed in `month`, as a positive amount rounded to the penny. */
  value: number;
  baseValue: number;
  baseMonth: CheckInMonth;
  interestRate: number;
  monthlyPayment: number;
}

const toNumber = (value: unknown): number | null => {
  if (value === null || value === undefined || value === "") {
    return null;
  }
  const n = Number(value);
  return Number.isFinite(n) ? n : null;
};

/** Whether a saved balance is set, read as `selectSavedNetWorthSeries` reads it (D22). */
export const hasSavedBalance = (value: unknown): boolean => toNumber(value) !== null;

/**
 * The calculated balance for a loan or mortgage: the latest recorded figure, with one month of
 * interest and one regular payment for each month since (the engine's amortisation step). Null
 * when the type, the rate, the payment or a base figure is missing: the check-in never guesses.
 */
export function calculateCheckInBalance(input: CalculatedBalanceInput): CalculatedBalance | null {
  if (!CALCULABLE_ACCOUNT_TYPES.includes(String(input.type ?? ""))) {
    return null;
  }
  const rate = toNumber(input.interestRate);
  const payment = toNumber(input.monthlyPayment);
  if (rate === null || rate < 0 || payment === null || payment <= 0 || !input.base) {
    return null;
  }
  const months = monthsBetween(input.base.month, input.month);
  if (!Number.isFinite(months) || months < 1) {
    return null;
  }
  const baseValue = Math.abs(input.base.value);
  const saved = toNumber(input.savedBalance);
  if (saved !== null && Math.round(Math.abs(saved) * 100) !== Math.round(baseValue * 100)) {
    return null;
  }
  return {
    value: projectAmortisedBalance({
      balanceGbp: baseValue,
      interestRateApr: rate,
      monthlyPaymentGbp: payment,
      months,
    }),
    baseValue,
    baseMonth: input.base.month,
    interestRate: rate,
    monthlyPayment: payment,
  };
}

/* ------------------------------------------------------------------------------------------ */
/* Months                                                                                      */
/* ------------------------------------------------------------------------------------------ */

export function isCheckInMonth(value: unknown): value is CheckInMonth {
  return typeof value === "string" && CHECK_IN_MONTH_RE.test(value);
}

function monthToIndex(month: CheckInMonth): number {
  const m = CHECK_IN_MONTH_RE.exec(month);
  if (!m) {
    throw new Error(`Not a month key: ${month}`);
  }
  return Number(m[1]) * 12 + (Number(m[2]) - 1);
}

/**
 * The year and month numbers of a key, split on "-" as `Number` reads them. A key from
 * `addCheckInMonths` (which throws on a bad key) or `indexToMonth` always holds a "-", so the
 * split always has a first and a second part and the throw cannot be reached.
 */
function splitMonthKey(month: CheckInMonth): [number, number] {
  const [year, monthNum] = month.split("-").map(Number);
  if (year === undefined || monthNum === undefined) {
    throw new Error(`Not a month key: ${month}`);
  }
  return [year, monthNum];
}

function indexToMonth(index: number): CheckInMonth {
  const year = Math.floor(index / 12);
  return `${year}-${String((index % 12) + 1).padStart(2, "0")}`;
}

/** `month` moved by `n` months ("2026-11" and -1 is "2026-10"). Throws on a bad key. */
export function addCheckInMonths(month: CheckInMonth, n: number): CheckInMonth {
  return indexToMonth(monthToIndex(month) + n);
}

/** Negative when `a` is before `b`, zero when equal, positive after. Throws on a bad key. */
export function compareCheckInMonths(a: CheckInMonth, b: CheckInMonth): number {
  return monthToIndex(a) - monthToIndex(b);
}

/* ------------------------------------------------------------------------------------------ */
/* Inputs and the history rows                                                                 */
/* ------------------------------------------------------------------------------------------ */

/** The account fields the snapshot feature reads. */
export interface SnapshotAccountInput {
  id?: string | null;
  name?: string | null;
  type?: string | null;
  /** Savings and investment accounts: marked "This is a child's money". */
  childMoney?: boolean | null;
  /** The saved current balance (D22). Debts may be stored negative. */
  balance?: number | string | null;
  connectionId?: string | null;
  /** The day the account was closed; null while it is open. */
  closedOn?: string | null;
  /** E34: a joint account counts at `sharePercent` in net worth, as on the dashboard. */
  ownership?: AccountOwnership | string | null;
  sharePercent?: number | string | null;
}

/** A history row as the backend returns it (`GET /account-details`). */
export interface AccountDetailInput {
  accountId?: string | null;
  account_id?: string | null;
  year?: number | string | null;
  month?: number | string | null;
  value?: number | string | null;
  source?: string | null;
}

/** The account fields the check-in reads (a superset of the snapshot input). */
export interface CheckInAccountInput extends SnapshotAccountInput {
  interestRate?: number | string | null;
  /** The regular monthly payment for a loan or mortgage. */
  monthlyContribution?: number | string | null;
  termMonths?: number | string | null;
  /** ISO date, for example "2026-03-31". */
  fixedRateEndDate?: string | null;
}

/** The `PUT /snapshots/:month` body. */
export interface SnapshotPayload {
  /** `source` (check-in only): a typed figure, a confirmed "No change" or a kept calculated one. */
  values: Array<{
    accountId: string;
    value: number;
    source?: "manual" | "confirmed" | "calculated";
  }>;
  complete?: boolean;
  /** Sent by the check-in's own saves: the backend records the month's check-in as started. */
  checkIn?: boolean;
}

/** History rows in the engine's snapshot shape (ids lower-cased, rows without an id dropped). */
export function toSnapshotRows(details: ReadonlyArray<AccountDetailInput>): Array<SnapshotRow> {
  const rows: Array<SnapshotRow> = [];
  for (const d of details ?? []) {
    const accountId = String(d.accountId ?? d.account_id ?? "").toLowerCase();
    if (!accountId) {
      continue;
    }
    rows.push({
      accountId,
      year: Number(d.year),
      month: Number(d.month),
      value: d.value ?? "",
    });
  }
  return rows;
}

function rowMonth(r: { year?: unknown; month?: unknown }): CheckInMonth | null {
  const year = Number(r.year);
  const month = Number(r.month);
  if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
    return null;
  }
  return `${year}-${String(month).padStart(2, "0")}`;
}

function toSeriesAccounts(accounts: ReadonlyArray<SnapshotAccountInput>) {
  return (accounts ?? [])
    .filter((a) => a.id)
    .map((a) => ({
      id: String(a.id).toLowerCase(),
      type: String(a.type ?? "other"),
      name: a.name ?? undefined,
      childMoney: a.childMoney,
      closedOn: a.closedOn,
      ownership: a.ownership,
      sharePercent: a.sharePercent,
    }));
}

export interface PendingMonthInput {
  accounts: ReadonlyArray<SnapshotAccountInput>;
  details: ReadonlyArray<AccountDetailInput>;
  /** The current Europe/London month, "YYYY-MM". */
  currentMonth: CheckInMonth;
  /** Whether this month's check-in is finished. */
  checkedIn: boolean;
}

/**
 * Whether every open account has its own figure for the month, however it was given: typed, from a
 * bank, imported or given when the account was added (`backfill`). An account is passed over only
 * when its saved balance and its last recorded value are both zero.
 */
function everyOpenAccountRecorded(input: Omit<PendingMonthInput, "checkedIn">): boolean {
  const recorded = new Set<string>();
  const last = new Map<string, { month: CheckInMonth; value: number }>();
  for (const d of input.details) {
    const id = String(d.accountId ?? d.account_id ?? "").toLowerCase();
    const month = rowMonth(d);
    const value = toNumber(d.value);
    if (month === null || value === null || month > input.currentMonth) {
      continue;
    }
    if (month === input.currentMonth) {
      recorded.add(id);
    }
    if (month >= (last.get(id)?.month ?? month)) {
      last.set(id, { month, value });
    }
  }
  const open = input.accounts
    .filter((a) => a.id && !isClosedAccount(a))
    .map((a) => ({ id: String(a.id).toLowerCase(), balance: toNumber(a.balance) }));
  return (
    open.some((a) => recorded.has(a.id)) &&
    open.every((a) => recorded.has(a.id) || (a.balance === 0 && last.get(a.id)?.value === 0))
  );
}

/**
 * The series with the current month held as not recorded until its check-in is finished or every
 * open account has a figure for it. One balance saved on its own (an edited account, one added this
 * month) writes a row for the month, which alone must not make it count. Its figures stay as they
 * are: only `allCarried` is set. Left alone when no earlier month is recorded, so a first month
 * still shows. Whether the check-in itself is finished is a separate fact: reminders read that.
 */
export function holdPendingMonth(
  series: ReadonlyArray<NetWorthPoint>,
  input: PendingMonthInput,
): Array<NetWorthPoint> {
  const { currentMonth, checkedIn } = input;
  const hasEarlier = series.some((p) => p.month < currentMonth && !p.allCarried);
  return checkedIn || !hasEarlier || everyOpenAccountRecorded(input)
    ? [...series]
    : series.map((p) => (p.month === currentMonth ? { ...p, allCarried: true } : p));
}

/**
 * Net worth under the basis for every month from the first recorded month to `through`. In the
 * `through` month every account without a recorded row shows its saved balance (`account.balance`,
 * D22), so the last point equals the net worth on every other page.
 */
export function selectSavedNetWorthSeries(
  accounts: ReadonlyArray<SnapshotAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  through: CheckInMonth,
  basis: NetWorthBasis,
): Array<NetWorthPoint> {
  const currentBalances = new Map<string, number>();
  for (const a of accounts ?? []) {
    const balance = toNumber(a.balance);
    if (a.id && balance !== null) {
      currentBalances.set(String(a.id).toLowerCase(), balance);
    }
  }
  return selectNetWorthSeries(toSeriesAccounts(accounts), toSnapshotRows(details), basis, {
    through,
    currentBalances,
  });
}

/**
 * As `selectSavedNetWorthSeries`, but from recorded rows only: a month without an account's row
 * carries its last recorded value, saved balances are never read, and an account with no recorded
 * row is left out.
 */
export function selectRecordedNetWorthSeries(
  accounts: ReadonlyArray<SnapshotAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  through: CheckInMonth,
  basis: NetWorthBasis,
): Array<NetWorthPoint> {
  return selectNetWorthSeries(toSeriesAccounts(accounts), toSnapshotRows(details), basis, {
    through,
  });
}

/* ------------------------------------------------------------------------------------------ */
/* The back-fill list form (any month, one field per account)                                  */
/* ------------------------------------------------------------------------------------------ */

export type CheckInStatus =
  /** A connected account: the bank sync fills it in. */
  | "connected"
  /** A value is already recorded for this month. */
  | "recorded"
  /** Nothing recorded this month; `lastRecordedMonth` is the latest earlier month. */
  | "notUpdated"
  /** No value has ever been recorded. */
  | "noHistory";

export interface CheckInRow {
  accountId: string;
  name: string;
  type: string;
  isLiability: boolean;
  /** Recorded, but the user's net worth basis leaves this kind of account out. */
  outsideNetWorth: boolean;
  /** The bank sync fills in this month of this account (see `isBankFilledMonth`). */
  isConnected: boolean;
  status: CheckInStatus;
  /** Latest month before (or equal to) the target month that has a recorded value. */
  lastRecordedMonth: CheckInMonth | null;
  /**
   * Prefill for the field, as the figure the user sees: liabilities as the amount owed (positive).
   * Null leaves the field empty.
   */
  prefill: number | null;
  /**
   * An earlier month's value for a month with none of its own, as the user sees it. It is shown
   * beside the field and never put in it: a save writes only what the month holds or was typed.
   */
  earlierValue: number | null;
}

/**
 * Whether the bank sync fills in `month` of a bank-connected account: the current month, and every
 * month from the first one it recorded. The months before that are the user's own history.
 */
export function isBankFilledMonth(
  month: CheckInMonth,
  current: CheckInMonth,
  firstBankMonth: CheckInMonth | null,
): boolean {
  return (
    month === current ||
    (firstBankMonth !== null && compareCheckInMonths(month, firstBankMonth) >= 0)
  );
}

/** The first month the bank sync recorded for an account, or null when it has recorded none. */
export function firstBankMonth(
  accountId: string,
  details: ReadonlyArray<AccountDetailInput>,
): CheckInMonth | null {
  return checkInHistoryFor(accountId, details).find((r) => r.source === "connected")?.month ?? null;
}

/**
 * A student loan is stored as a negative amount owed like any other debt, so a check-in and an
 * earlier month show and send it as the positive amount owed (the backend signs it by type).
 */
export const isAskedAsOwed = (category: AccountCategory): boolean =>
  isLiabilityCategory(category) || category === "studentLoans";

/**
 * One row per account for the check-in of `month`. The prefill is the value already recorded for
 * that month. For the current month only, it falls back to the latest earlier recorded value, then
 * the account's current balance. An earlier month with no record starts empty, so back-filling
 * never saves a figure nobody gave for it. A closed account has a row only in the months before
 * the one it closed in.
 */
export function buildCheckInRows(
  accounts: ReadonlyArray<SnapshotAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  month: CheckInMonth,
  current: CheckInMonth,
  basis: NetWorthBasis,
): Array<CheckInRow> {
  const rows = toSnapshotRows(details);
  const target = monthToIndex(month);
  return (accounts ?? [])
    .filter((a) => {
      const closed = closedMonthOf(a);
      return a.id && (closed === null || target < monthToIndex(closed));
    })
    .map((a) => {
      const accountId = String(a.id).toLowerCase();
      const type = String(a.type ?? "other");
      const category = accountCategory({ type, childMoney: a.childMoney });
      const isLiability = isAskedAsOwed(category);
      let atMonth: number | null = null;
      let before: { index: number; value: number } | null = null;
      for (const r of rows) {
        if (r.accountId !== accountId) {
          continue;
        }
        const key = rowMonth(r);
        const value = toNumber(r.value);
        if (!key || value === null) {
          continue;
        }
        const idx = monthToIndex(key);
        if (idx === target) {
          atMonth = value;
        } else if (idx < target && (!before || idx >= before.index)) {
          before = { index: idx, value };
        }
      }
      const isConnected =
        Boolean(a.connectionId) &&
        isBankFilledMonth(month, current, firstBankMonth(accountId, details));
      const lastRecordedMonth =
        atMonth !== null ? month : before ? indexToMonth(before.index) : null;
      const earlier = before?.value ?? null;
      const shown = (value: number | null) =>
        value !== null && isLiability ? Math.abs(value) : value;
      const raw =
        atMonth ??
        (month === current ? (earlier ?? toNumber(a.balance)) : isConnected ? earlier : null);
      const status: CheckInStatus = isConnected
        ? "connected"
        : atMonth !== null
          ? "recorded"
          : before
            ? "notUpdated"
            : "noHistory";
      return {
        accountId,
        name: String(a.name ?? "Account"),
        type,
        isLiability,
        outsideNetWorth: !countsTowardNetWorth(category, basis),
        isConnected,
        status,
        lastRecordedMonth,
        prefill: shown(raw),
        earlierValue: raw === null ? shown(earlier) : null,
      };
    });
}

interface BuiltSnapshotPayload {
  payload: SnapshotPayload;
  saved: number;
  skipped: number;
}

/**
 * The `PUT /snapshots/:month` body for the list form. Connected accounts are left to the bank
 * sync; an empty field is skipped (a partial save). Liabilities are sent as the amount owed: the
 * backend signs them by account type (E30 D18). `complete` marks the month's check-in done only
 * when this is the current month and no manual account was skipped.
 */
export function buildSnapshotPayload(
  rows: ReadonlyArray<CheckInRow>,
  values: Readonly<Record<string, number | null | undefined>>,
  options: { isCurrentMonth: boolean },
): BuiltSnapshotPayload {
  const manual = rows.filter((r) => !r.isConnected);
  const out: SnapshotPayload["values"] = [];
  for (const r of manual) {
    const v = values[r.accountId];
    if (typeof v !== "number" || !Number.isFinite(v)) {
      continue;
    }
    const rounded = Math.round(v * 100) / 100;
    out.push({ accountId: r.accountId, value: r.isLiability ? Math.abs(rounded) : rounded });
  }
  const skipped = manual.length - out.length;
  const payload: SnapshotPayload = { values: out };
  if (options.isCurrentMonth && skipped === 0 && out.length > 0) {
    payload.complete = true;
  }
  return { payload, saved: out.length, skipped };
}

/* ------------------------------------------------------------------------------------------ */
/* The account-by-account check-in                                                             */
/* ------------------------------------------------------------------------------------------ */

/** How a check-in figure was given. Stored as the snapshot row's `source`. */
export type CheckInSource = "manual" | "confirmed" | "calculated";

/** The calculated figure a step offers (see `calculateCheckInBalance`). */
export type CalculatedFigure = CalculatedBalance;

/** Why a calculated figure is worth checking against a statement. */
export type StatementPrompt =
  | { kind: "yearSinceTyped" }
  | { kind: "fixedRateEnded"; endedMonth: CheckInMonth };

/** One recorded month for one account, as the check-in reads it. */
export interface CheckInHistoryRow {
  month: CheckInMonth;
  /** As stored (debts may be negative). */
  value: number;
  source: string | null;
}

export interface CheckInStep {
  accountId: string;
  name: string;
  type: string;
  /** Marked as a child's money, so its figure is in no total of the person's own. */
  childMoney: boolean;
  isLiability: boolean;
  /**
   * The figure "No change" repeats, as the user sees it (liabilities positive): the saved balance
   * (`account.balance`, the current balance under D22) when set, else the latest recorded value
   * before the month, else null.
   */
  lastValue: number | null;
  /**
   * The month `lastValue` was recorded in: the check-in month when the balance was saved in it,
   * else the latest month recorded before it, or null with no history.
   */
  lastMonth: CheckInMonth | null;
  /** Set for a loan or mortgage with everything needed to calculate (rate, payment, base). */
  calculated: CalculatedFigure | null;
  statementPrompt: StatementPrompt | null;
  /** Already recorded for the check-in month (a resumed check-in), as the user sees it. */
  recorded: { value: number; source: string | null } | null;
}

/**
 * Order by how often a balance changes: day-to-day money first, slow-moving balances (pension,
 * property, mortgage, student loan) last. Unknown types go at the end, in saved order.
 */
export const CHECK_IN_TYPE_ORDER: ReadonlyArray<string> = [
  "Current",
  "Saving",
  "Credit Card",
  "Investment",
  "Owed",
  "Loan",
  "Pension",
  "Property",
  "Mortgage",
  "Student Loan",
];

/** One account's recorded months, oldest first. */
export function checkInHistoryFor(
  accountId: string,
  details: ReadonlyArray<AccountDetailInput>,
): Array<CheckInHistoryRow> {
  const id = accountId.toLowerCase();
  const rows: Array<CheckInHistoryRow> = [];
  for (const d of details ?? []) {
    if (String(d.accountId ?? d.account_id ?? "").toLowerCase() !== id) {
      continue;
    }
    const month = rowMonth(d);
    const value = toNumber(d.value);
    if (!month || value === null) {
      continue;
    }
    rows.push({ month, value, source: d.source ?? null });
  }
  return rows.sort((a, b) => compareCheckInMonths(a.month, b.month));
}

/** The fixed-rate end as a month key, or null. */
const fixedEndMonth = (iso: string | null | undefined): CheckInMonth | null => {
  const m = /^(\d{4})-(\d{2})/.exec(iso ?? "");
  return m ? `${m[1]}-${m[2]}` : null;
};

/**
 * The quiet "check against a statement" prompt on a calculated figure: when no figure has been
 * typed for a year, or a recorded fixed-rate end date has passed since the last typed figure.
 */
export function statementPromptFor(
  account: Pick<CheckInAccountInput, "fixedRateEndDate">,
  rows: ReadonlyArray<CheckInHistoryRow>,
  month: CheckInMonth,
): StatementPrompt | null {
  const typed = rows.filter((r) => r.source === "manual" || r.source === "onboarding");
  const lastTyped = typed.at(-1)?.month ?? null;
  const ended = fixedEndMonth(account.fixedRateEndDate);
  if (
    ended &&
    compareCheckInMonths(ended, month) < 0 &&
    (lastTyped === null || compareCheckInMonths(lastTyped, ended) <= 0)
  ) {
    return { kind: "fixedRateEnded", endedMonth: ended };
  }
  if (lastTyped === null || monthsBetween(lastTyped, month) >= 12) {
    return { kind: "yearSinceTyped" };
  }
  return null;
}

/**
 * One step per manual account, ordered by how often it changes. Connected and closed accounts are
 * skipped.
 */
export function buildCheckInSteps(
  accounts: ReadonlyArray<CheckInAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  month: CheckInMonth,
): Array<CheckInStep> {
  const rank = (type: string) => {
    const i = CHECK_IN_TYPE_ORDER.indexOf(type);
    return i === -1 ? CHECK_IN_TYPE_ORDER.length : i;
  };
  return (accounts ?? [])
    .map((account, index) => ({ account, index }))
    .filter(({ account }) => account.id && !account.connectionId && !isClosedAccount(account))
    .sort(
      (a, b) =>
        rank(String(a.account.type ?? "")) - rank(String(b.account.type ?? "")) ||
        a.index - b.index,
    )
    .map(({ account }) => {
      const accountId = String(account.id).toLowerCase();
      const type = String(account.type ?? "other");
      const isLiability = isCheckInLiability(type);
      const rows = checkInHistoryFor(accountId, details);
      // A `backfill` row in the month is the balance an account was added with (system audit
      // slice 4) or one a migration filled in: a figure, not a check-in answer, so the step stays
      // open (CH-3, L70: a new account does not finish the check-in).
      const atMonth = rows.find((r) => r.month === month && r.source !== "backfill") ?? null;
      const before = rows.filter((r) => compareCheckInMonths(r.month, month) < 0).at(-1) ?? null;
      const shown = (v: number) => (isLiability ? Math.abs(v) : v);
      // No change repeats the saved balance (the current balance, D22), not the latest recorded
      // month: with no saved balance it falls back to the latest recorded figure.
      const saved = toNumber(account.balance);
      const lastValue = saved !== null ? shown(saved) : before ? shown(before.value) : null;
      const savedInMonth = saved !== null && rows.some((r) => r.month === month);
      // The calculated figure starts from the latest recorded figure, as the backend recomputes it.
      const calculated = calculateCheckInBalance({
        type: account.type,
        interestRate: account.interestRate,
        monthlyPayment: account.monthlyContribution,
        base: before ? { value: before.value, month: before.month } : null,
        month,
        savedBalance: account.balance,
      });
      return {
        accountId,
        name: String(account.name ?? "Account"),
        type,
        childMoney: account.childMoney === true,
        isLiability,
        lastValue,
        lastMonth: savedInMonth ? month : (before?.month ?? null),
        calculated,
        statementPrompt: calculated ? statementPromptFor(account, rows, month) : null,
        recorded: atMonth ? { value: shown(atMonth.value), source: atMonth.source } : null,
      };
    });
}

/** Whether an account's balance is money owed, which the check-in shows as a positive amount. */
export function isCheckInLiability(type: string): boolean {
  return isAskedAsOwed(categorizeAccountType(type));
}

/** The first step with nothing recorded this month: where a resumed check-in starts. */
export function resumeIndex(steps: ReadonlyArray<CheckInStep>): number {
  const i = steps.findIndex((s) => s.recorded === null);
  return i === -1 ? steps.length : i;
}

export interface CheckInPartDoneInput {
  accounts: ReadonlyArray<CheckInAccountInput>;
  details: ReadonlyArray<AccountDetailInput>;
  /** The Europe/London month the check-in is for. */
  currentMonth: CheckInMonth;
  /** The latest month a check-in was started for (`GET /snapshots/check-ins`); unknown is null. */
  latestStartedMonth: CheckInMonth | null | undefined;
  /** The latest finished check-in month; unknown is null. */
  latestCompletedMonth: CheckInMonth | null | undefined;
}

/**
 * Whether this month's check-in is part done, so the way in says "Continue check-in" (CH-3): the
 * check-in saved a balance this month (its started row) and is not finished, at least one of its
 * steps holds a figure for the month and at least one still has none. Only the check-in writes the
 * started row, so a rename, a connected sync or an agent write never makes it part done. The steps
 * are the check-in's own: connected accounts are left out and an account's first `backfill` row
 * leaves its step open, so an account added mid-month is one still to do.
 */
export function selectCheckInPartDone(input: CheckInPartDoneInput): boolean {
  const { currentMonth, latestStartedMonth, latestCompletedMonth } = input;
  if (!latestStartedMonth || compareCheckInMonths(latestStartedMonth, currentMonth) !== 0) {
    return false;
  }
  if (latestCompletedMonth && compareCheckInMonths(latestCompletedMonth, currentMonth) >= 0) {
    return false;
  }
  const steps = buildCheckInSteps(input.accounts, input.details, currentMonth);
  return steps.some((s) => s.recorded !== null) && steps.some((s) => s.recorded === null);
}

/** An answer to one step. */
export type CheckInAnswer =
  | { kind: "update"; value: number }
  | { kind: "noChange" }
  | { kind: "keepCalculated" };

export interface CheckInValue {
  accountId: string;
  /** As the user sees it: liabilities positive (the backend signs by account type). */
  value: number;
  source: CheckInSource;
}

/**
 * The value an answer records, or null when it records nothing (No change with no earlier figure).
 * A typed figure equal to the calculated one is still the user's own figure (`manual`).
 */
export function answerValue(step: CheckInStep, answer: CheckInAnswer): CheckInValue | null {
  const round = (v: number) => Math.round(Math.abs(v) * 100) / 100;
  if (answer.kind === "update") {
    const v = step.isLiability ? round(answer.value) : Math.round(answer.value * 100) / 100;
    return { accountId: step.accountId, value: v, source: "manual" };
  }
  if (answer.kind === "keepCalculated" && step.calculated) {
    return { accountId: step.accountId, value: step.calculated.value, source: "calculated" };
  }
  if (step.lastValue === null) {
    return null;
  }
  return { accountId: step.accountId, value: step.lastValue, source: "confirmed" };
}

/** The default answer for "No change to the rest": calculated figures kept, the rest repeated. */
export function restAnswer(step: CheckInStep): CheckInAnswer {
  return step.calculated ? { kind: "keepCalculated" } : { kind: "noChange" };
}

/**
 * The `PUT /snapshots/:month` body for some answered values. `complete` is set once every step has
 * a value for the month (already recorded or in this save). `withSource` adds each value's source
 * once the backend accepts it.
 */
export function checkInPayload(
  steps: ReadonlyArray<CheckInStep>,
  values: ReadonlyArray<CheckInValue>,
  answeredIds: ReadonlySet<string>,
  options: { withSource: boolean },
): SnapshotPayload {
  const payload: SnapshotPayload = {
    values: values.map((v) =>
      options.withSource
        ? { accountId: v.accountId, value: v.value, source: v.source }
        : { accountId: v.accountId, value: v.value },
    ),
  };
  const done = steps.every(
    (s) =>
      s.recorded !== null ||
      answeredIds.has(s.accountId) ||
      values.some((v) => v.accountId === s.accountId),
  );
  if (values.length > 0) {
    payload.checkIn = true;
  }
  if (done && values.length > 0) {
    payload.complete = true;
  }
  return payload;
}

/** The same payload with every `source` removed, for a backend that does not accept it yet. */
export function withoutSource(payload: SnapshotPayload): SnapshotPayload {
  return {
    ...payload,
    values: payload.values.map(({ accountId, value }) => ({ accountId, value })),
  };
}

/** True when the payload carries a `source` on any value. */
export function hasSource(payload: SnapshotPayload): boolean {
  return payload.values.some((v) => v.source !== undefined);
}

/** What a step holds for the month: this check-in's answer, else what was already recorded. */
export interface StepFigure {
  value: number;
  source: CheckInSource | null;
  /** Answered in this check-in (not recorded before it opened). */
  fromSession: boolean;
}

const KNOWN_SOURCES = new Set<string>(["manual", "confirmed", "calculated"]);
const isKnownSource = (source: string): source is CheckInSource => KNOWN_SOURCES.has(source);

export function stepFigure(
  step: CheckInStep,
  answer: CheckInValue | null | undefined,
): StepFigure | null {
  if (answer) {
    return { value: answer.value, source: answer.source, fromSession: true };
  }
  if (!step.recorded) {
    return null;
  }
  const source = step.recorded.source;
  return {
    value: step.recorded.value,
    source: source && isKnownSource(source) ? source : null,
    fromSession: false,
  };
}

export type DoneKind = "updated" | "noChange" | "calculated";

const samePence = (a: number, b: number) => Math.round(a * 100) === Math.round(b * 100);

/**
 * How a done step reads. A figure with a known source (an answer from this check-in, or a row
 * already recorded this month) reads by that source: manual is Updated, confirmed is No change,
 * calculated is Calculated. The saved balance is never compared then, because saving the month
 * moves it to the same figure. Only a recorded row with no known source falls back to comparing
 * with `lastValue`.
 */
export function doneKind(step: CheckInStep, figure: StepFigure): DoneKind {
  if (figure.source === "calculated") {
    return "calculated";
  }
  if (figure.source === "confirmed") {
    return "noChange";
  }
  if (figure.source === "manual" || figure.fromSession) {
    return "updated";
  }
  return step.lastValue !== null && samePence(figure.value, step.lastValue)
    ? "noChange"
    : "updated";
}

export interface CheckInChange {
  accountId: string;
  name: string;
  /** As the user sees it: debts positive. */
  value: number;
  /** The saved balance before the check-in (`step.lastValue`), debts positive; null when none. */
  previous: number | null;
  calculated: boolean;
}

export interface CheckInSummary {
  /**
   * Accounts whose figure the user changed in this check-in, in check-in order: a typed figure
   * (`manual`) or a kept calculated figure that differs by £1 or more from the account's saved
   * balance before the check-in (`step.lastValue`). A confirmed "No change" is never listed, nor is
   * a figure recorded before the check-in opened.
   */
  changed: Array<CheckInChange>;
  /** Net worth for the check-in month under the user's basis, from the saved values. */
  netWorth: number | null;
  /**
   * Change on `previousMonth`, or null when no account that counts toward net worth has a figure
   * recorded before the check-in month.
   */
  change: number | null;
  /**
   * The month `change` compares with: the latest one before the check-in month with a recorded
   * figure, as Home's. That can be long ago. The month before the check-in's when there is none.
   */
  previousMonth: CheckInMonth;
  /** Change in total debts (liabilities) since `previousMonth`, or null with no earlier baseline. */
  debtsChange?: number | null;
  /** Accounts whose first recorded figure is in this check-in (no earlier history row). */
  accountsAdded?: number;
}

/** Figures read in whole pounds: a difference under £1 is no change in the summary. */
const SUMMARY_TOLERANCE = 1;

/**
 * The end-of-check-in summary: what the user changed, and net worth against the latest earlier
 * month with a recorded figure, under the user's basis. The list compares each answer from this
 * check-in with the saved balance it replaces (what the user saw as "Current balance"); the net worth line compares with one baseline
 * per account (the latest figure recorded before the month, else the saved balance). The answers are merged
 * into the saved history the way the backend stores them (debts negative), so the figure matches
 * the history page once it reloads.
 */
export function buildCheckInSummary(
  steps: ReadonlyArray<CheckInStep>,
  answers: Readonly<Record<string, CheckInValue>>,
  accounts: ReadonlyArray<SnapshotAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  month: CheckInMonth,
  basis: NetWorthBasis,
): CheckInSummary {
  const monthBefore = addCheckInMonths(month, -1);
  const comparedWith =
    selectRecordedNetWorthSeries(
      accounts,
      (details ?? []).filter((d) => (rowMonth(d) ?? month) < month),
      monthBefore,
      basis,
    )
      .filter((p) => !p.allCarried)
      .at(-1)?.month ?? null;
  const previousMonth = comparedWith ?? monthBefore;
  const [year, monthNum] = splitMonthKey(month);
  const [prevYear, prevMonthNum] = splitMonthKey(previousMonth);

  // One baseline per account, as stored (debts may be negative).
  const baseline = new Map<string, number>();
  const hadEarlierHistory = new Set<string>();
  let anyEarlier = false;
  for (const a of accounts ?? []) {
    if (!a.id) {
      continue;
    }
    const id = String(a.id).toLowerCase();
    const before = checkInHistoryFor(id, details)
      .filter((r) => compareCheckInMonths(r.month, month) < 0)
      .at(-1);
    if (before) {
      anyEarlier = true;
      hadEarlierHistory.add(id);
    }
    const value = before ? before.value : isClosedAccount(a) ? null : toNumber(a.balance);
    if (value !== null) {
      baseline.set(id, value);
    }
  }

  const changed: Array<CheckInChange> = [];
  for (const step of steps) {
    const answer = answers[step.accountId];
    // Only a figure the user gave in this check-in: a confirmed No change is never a change.
    if (!answer || answer.source === "confirmed") {
      continue;
    }
    if (step.lastValue !== null && Math.abs(answer.value - step.lastValue) < SUMMARY_TOLERANCE) {
      continue;
    }
    changed.push({
      accountId: step.accountId,
      name: step.name,
      value: answer.value,
      previous: step.lastValue,
      calculated: answer.source === "calculated",
    });
  }

  const answered = new Set(Object.keys(answers));
  const owed = new Map(steps.map((s) => [s.accountId, s.isLiability]));
  const idOf = (d: AccountDetailInput) => String(d.accountId ?? d.account_id ?? "").toLowerCase();
  // The month as saved (recorded rows not replaced by an answer, then the answers), after one
  // baseline row per account in the month compared with, where a balance not updated since stands.
  const merged: Array<AccountDetailInput> = [
    ...[...baseline].map(([accountId, value]) => ({
      accountId,
      year: prevYear,
      month: prevMonthNum,
      value,
    })),
    ...(details ?? []).filter(
      (d) => !answered.has(idOf(d)) && Number(d.year) === year && Number(d.month) === monthNum,
    ),
    ...Object.values(answers).map((a) => ({
      accountId: a.accountId,
      year,
      month: monthNum,
      value: owed.get(a.accountId) ? -Math.abs(a.value) : a.value,
    })),
  ];
  const series = selectSavedNetWorthSeries(accounts, merged, month, basis);
  const now = series.find((p) => p.month === month) ?? null;
  const before = comparedWith ? (series.find((p) => p.month === comparedWith) ?? null) : null;
  const accountsAdded =
    anyEarlier && now ? now.accounts.filter((a) => !hadEarlierHistory.has(a.accountId)).length : 0;
  return {
    changed,
    netWorth: now ? now.netWorth : null,
    change: now && before ? now.netWorth - before.netWorth : null,
    previousMonth,
    debtsChange: now && before ? now.totalLiabilities - before.totalLiabilities : null,
    accountsAdded,
  };
}
