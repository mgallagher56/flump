import {
  firstBankMonth,
  isBankFilledMonth,
  addCheckInMonths,
  compareCheckInMonths,
  holdPendingMonth,
  nextCheckInDate as nextCheckInDay,
  selectAccountChangeEffect,
  selectAccountDeltas,
  selectSavedNetWorthSeries,
  toSnapshotRows,
} from "@flump/finance-engine";
import type {
  AccountDetailInput,
  CheckInScheduleInput,
  NetWorthBasis,
  NetWorthPoint,
  SnapshotAccountInput,
} from "@flump/finance-engine";
import { formatMonthTick } from "@repo/ui";

/**
 * Monthly snapshots (E30 PR2): the pure model behind the check-in sheet and the history page.
 * Everything here is saved data. Nothing is a scenario, and nothing writes until the user saves.
 * The check-in's pure rules (month keys, the list form's rows and payload) live in
 * `@flump/finance-engine` for the mobile app; they are re-exported here.
 */

export {
  type AccountDetailInput,
  buildCheckInRows,
  buildSnapshotPayload,
  type SnapshotAccountInput,
  type SnapshotPayload,
} from "@flump/finance-engine";

import type { MonthKey } from "~/utils/londonMonth";

export { londonMonth, type MonthKey } from "~/utils/londonMonth";

const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

export const addMonths: (month: MonthKey, n: number) => MonthKey = addCheckInMonths;

export const compareMonths: (a: MonthKey, b: MonthKey) => number = compareCheckInMonths;

/** "November 2026". */
export function formatMonth(month: MonthKey): string {
  const m = MONTH_RE.exec(month);
  if (!m) {
    return month;
  }
  return new Intl.DateTimeFormat("en-GB", {
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)));
}

/** "Nov 26" and "Sep 26" (never "Sept"), for chart axes (copy audit 4.3). */
function formatMonthShort(month: MonthKey): string {
  if (!MONTH_RE.test(month)) {
    return month;
  }
  return formatMonthTick(month, "2-digit");
}

/** Today's Europe/London calendar date, "YYYY-MM-DD" (the check-in day rules compare it). */
export function londonDate(now: Date = new Date()): string {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).formatToParts(now);
  const part = (type: string, fallback: string) =>
    parts.find((p) => p.type === type)?.value ?? fallback;
  return `${part("year", "1970")}-${part("month", "01")}-${part("day", "01")}`;
}

/** Today's London date when it falls in `month`, otherwise that month's 1st (a stable default). */
export function londonDateIn(month: MonthKey, now: Date = new Date()): string {
  const today = londonDate(now);
  return today.startsWith(`${month}-`) ? today : `${month}-01`;
}

/**
 * The next check-in date on the user's chosen check-in day (UX Batch E), as "28 November 2026".
 * The rule (this month's date while it is ahead and unrecorded, otherwise next month's, with days
 * past a month's end on its last day) lives in `@flump/finance-engine`.
 */
export function nextCheckInDate(input: CheckInScheduleInput): string {
  const date = nextCheckInDay(input);
  const [year, month, day] = date.split("-").map(Number);
  return new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(Date.UTC(year ?? 1970, (month ?? 1) - 1, day ?? 1)));
}

/** History length decides what the page can show (E30 PR2 empty states). */
type HistoryStage = "none" | "single" | "pair" | "trend";

export interface AccountChange {
  accountId: string;
  name: string;
  isLiability: boolean;
  current: number;
  previous: number;
  /** Current minus previous, in the account's own terms: a debt that grows is a positive change. */
  change: number;
  /** The change's effect on net worth: the same as `change`, with the sign flipped for a debt. */
  effect: number;
  carried: boolean;
  /** How this month's figure was given, when not typed: "calculated" or "confirmed" (R2-5). */
  currentSource?: "calculated" | "confirmed" | null;
}

export interface SnapshotHistory {
  stage: HistoryStage;
  series: Array<NetWorthPoint>;
  /** Months that have at least one recorded (not carried) value. */
  recordedMonths: number;
  latest: NetWorthPoint | null;
  /** The latest month with a recorded value (a carried current month is skipped). */
  latestRecorded: NetWorthPoint | null;
  /** The recorded month before `latestRecorded`, compared against it. */
  previousRecorded: NetWorthPoint | null;
  /** Per-account change between the last two recorded months, empty with fewer than two. */
  accountChanges: Array<AccountChange>;
  firstMonth: MonthKey | null;
}

/**
 * Builds the whole history view from saved data. The series runs to the current month, so a month
 * with no check-in yet shows as carried forward. In the current month every account without a
 * recorded row shows its saved balance (`account.balance`, D22), so the last point equals the net
 * worth on every other page. The month counts as recorded once its check-in is completed
 * (`checkedIn`) or every open account has a figure for it (`holdPendingMonth`).
 */
export function buildSnapshotHistory(
  accounts: ReadonlyArray<SnapshotAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  current: MonthKey,
  basis: NetWorthBasis,
  checkedIn = true,
): SnapshotHistory {
  const names = new Map(
    (accounts ?? []).filter((a) => a.id).map((a) => [String(a.id).toLowerCase(), a.name ?? ""]),
  );
  const series = holdPendingMonth(selectSavedNetWorthSeries(accounts, details, current, basis), {
    accounts,
    details,
    currentMonth: current,
    checkedIn,
  });
  const recordedMonths = series.filter((p) => !p.allCarried).length;
  const stage: HistoryStage =
    recordedMonths === 0
      ? "none"
      : recordedMonths === 1
        ? "single"
        : recordedMonths === 2
          ? "pair"
          : "trend";
  const latest = series.at(-1) ?? null;
  const recorded = series.filter((p) => !p.allCarried);
  const latestRecorded = recorded.at(-1) ?? null;
  const previousRecorded = recorded.at(-2) ?? null;
  // Sorted by group, name, then id: the engine returns rows in account-id order, and ids are random,
  // so without this the table order changed from one user (and one test run) to the next.
  const sourceAt = (accountId: string, month: MonthKey): AccountChange["currentSource"] => {
    const [y, m] = month.split("-").map(Number);
    const row = (details ?? []).find(
      (d) =>
        String(d.accountId ?? d.account_id ?? "").toLowerCase() === accountId &&
        Number(d.year) === y &&
        Number(d.month) === m,
    );
    return row?.source === "calculated" || row?.source === "confirmed" ? row.source : null;
  };
  const accountChanges: Array<AccountChange> =
    latestRecorded && previousRecorded
      ? selectAccountDeltas(previousRecorded, latestRecorded)
          .map((d) => {
            const a = latestRecorded.accounts.find((x) => x.accountId === d.accountId);
            return {
              accountId: d.accountId,
              name: String(names.get(d.accountId) || "Account"),
              isLiability: a?.isLiability ?? false,
              current: d.current,
              previous: d.previous,
              change: d.change,
              // Never -0, so an unchanged debt never reads as -0.
              effect: selectAccountChangeEffect(d.change, a?.isLiability ?? false),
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
  return {
    stage,
    series,
    recordedMonths,
    latest,
    latestRecorded,
    previousRecorded,
    accountChanges,
    firstMonth: series[0]?.month ?? null,
  };
}

/**
 * Chart points: `netWorth` is the plotted value (an account's balance on the account page), and
 * `recorded` is the same value in a month with a check-in, or null in a carried one, so the line can
 * mark which months were checked in.
 */
export interface HistoryChartPoint {
  month: MonthKey;
  label: string;
  netWorth: number;
  recorded: number | null;
}

/** One month on a line chart: its value, and whether it is carried (not recorded). */
export interface LinePointInput {
  month: MonthKey;
  value: number;
  carried: boolean;
}

/** Line chart points for any monthly series, net worth or one account's balance. */
export function toLinePoints(rows: ReadonlyArray<LinePointInput>): Array<HistoryChartPoint> {
  return rows.map((p) => ({
    month: p.month,
    label: formatMonthShort(p.month),
    netWorth: p.value,
    recorded: p.carried ? null : p.value,
  }));
}

export function toChartPoints(series: ReadonlyArray<NetWorthPoint>): Array<HistoryChartPoint> {
  return toLinePoints(
    series.map((p) => ({ month: p.month, value: p.netWorth, carried: p.allCarried })),
  );
}

/**
 * A projection from a single snapshot: net worth plus the saved monthly surplus for the next
 * `months` months. Illustrative only; returns [] when the surplus is unknown.
 */
export function projectFromSnapshot(
  start: { month: MonthKey; netWorth: number },
  monthlySurplus: number | null,
  months = 6,
): Array<{ month: MonthKey; label: string; projected: number }> {
  if (monthlySurplus === null || !Number.isFinite(monthlySurplus)) {
    return [];
  }
  return Array.from({ length: months + 1 }, (_, i) => {
    const month = addMonths(start.month, i);
    return {
      month,
      label: formatMonthShort(month),
      projected: Math.round((start.netWorth + monthlySurplus * i) * 100) / 100,
    };
  });
}

/** Neutral count: "1 month of history", "14 months of history". */
export function historyCountLabel(recordedMonths: number): string {
  return `${recordedMonths} ${recordedMonths === 1 ? "month" : "months"} of history`;
}

/** The latest month with a recorded value, or null. */
export function latestRecordedMonth(details: ReadonlyArray<AccountDetailInput>): MonthKey | null {
  let best: MonthKey | null = null;
  for (const r of toSnapshotRows(details)) {
    const year = Number(r.year);
    const month = Number(r.month);
    if (!Number.isInteger(year) || !Number.isInteger(month) || month < 1 || month > 12) {
      continue;
    }
    const key = `${year}-${String(month).padStart(2, "0")}`;
    if (best === null || compareMonths(key, best) > 0) {
      best = key;
    }
  }
  return best;
}

/** Every month ("YYYY-MM") with a recorded value for one of `accountIds` (ids in any case). */
export function recordedMonthSet(
  details: ReadonlyArray<AccountDetailInput>,
  accountIds: Iterable<string>,
): Set<MonthKey> {
  const ids = new Set([...accountIds].map((id) => id.toLowerCase()));
  const months = new Set<MonthKey>();
  for (const r of toSnapshotRows(details)) {
    if (!ids.has(r.accountId) || r.value === "" || r.value === null) {
      continue;
    }
    const key = `${r.year}-${String(r.month).padStart(2, "0")}`;
    if (MONTH_RE.test(key)) {
      months.add(key);
    }
  }
  return months;
}

/**
 * Every month with a balance the user keeps themselves: all of an account's months, but on a
 * bank-connected account only the ones its bank does not fill in.
 */
export function userRecordedMonths(
  accounts: ReadonlyArray<SnapshotAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  currentMonth: MonthKey,
): Set<MonthKey> {
  const months = new Set<MonthKey>();
  for (const account of accounts) {
    if (!account.id) {
      continue;
    }
    const first = account.connectionId ? firstBankMonth(account.id, details) : null;
    for (const month of recordedMonthSet(details, [account.id])) {
      if (!account.connectionId || !isBankFilledMonth(month, currentMonth, first)) {
        months.add(month);
      }
    }
  }
  return months;
}

/**
 * The month "Add an earlier month" opens on: the latest month from `from` back to `earliest` with
 * nothing recorded, so reopening it never lands on a month already filled in. `from` when every
 * one of those months has balances.
 */
export function latestUnrecordedMonth(
  recorded: ReadonlySet<MonthKey>,
  from: MonthKey,
  earliest: MonthKey,
): MonthKey {
  for (let m = from; compareMonths(m, earliest) >= 0; m = addMonths(m, -1)) {
    if (!recorded.has(m)) {
      return m;
    }
  }
  return from;
}
