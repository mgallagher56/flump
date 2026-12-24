import {
  addCheckInMonths,
  compareCheckInMonths,
  firstBankMonth,
  isBankFilledMonth,
  isCheckInMonth,
  toSnapshotRows,
} from "./check-in.js";
import type { AccountDetailInput, CheckInMonth, SnapshotAccountInput } from "./check-in.js";

/** The first month Flump records a balance for, as the backend's `EARLIEST_SNAPSHOT`. */
export const EARLIEST_SNAPSHOT_MONTH: CheckInMonth = "2000-01";

/** Every month ("YYYY-MM") with a recorded value for one of `accountIds` (ids in any case). */
export function recordedMonthSet(
  details: ReadonlyArray<AccountDetailInput>,
  accountIds: Iterable<string>,
): Set<CheckInMonth> {
  const ids = new Set([...accountIds].map((id) => id.toLowerCase()));
  const months = new Set<CheckInMonth>();
  for (const r of toSnapshotRows(details)) {
    if (!ids.has(r.accountId) || r.value === "" || r.value === null) {
      continue;
    }
    const key = `${r.year}-${String(r.month).padStart(2, "0")}`;
    if (isCheckInMonth(key)) {
      months.add(key);
    }
  }
  return months;
}

/** The recorded months a person fills in: on a connected account, only those its bank does not. */
export function userRecordedMonths(
  accounts: ReadonlyArray<SnapshotAccountInput>,
  details: ReadonlyArray<AccountDetailInput>,
  currentMonth: CheckInMonth,
): Set<CheckInMonth> {
  const months = new Set<CheckInMonth>();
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

/** The latest month from `from` back to `earliest` with nothing recorded, else `from`. */
export function latestUnrecordedMonth(
  recorded: ReadonlySet<CheckInMonth>,
  from: CheckInMonth,
  earliest: CheckInMonth = EARLIEST_SNAPSHOT_MONTH,
): CheckInMonth {
  for (let m = from; compareCheckInMonths(m, earliest) >= 0; m = addCheckInMonths(m, -1)) {
    if (!recorded.has(m)) {
      return m;
    }
  }
  return from;
}

/** The years an earlier month can be in, newest first, and the months of `month`'s own year. */
export function earlierMonthChoices(
  month: CheckInMonth,
  currentMonth: CheckInMonth,
): { years: Array<string>; months: Array<string> } {
  const latest = addCheckInMonths(currentMonth, -1);
  const latestYear = Number(latest.slice(0, 4));
  const earliestYear = Number(EARLIEST_SNAPSHOT_MONTH.slice(0, 4));
  const inYear = month.slice(0, 4);
  return {
    years: Array.from({ length: latestYear - earliestYear + 1 }, (_, i) => String(latestYear - i)),
    months: Array.from({ length: 12 }, (_, i) => String(i + 1).padStart(2, "0")).filter(
      (m) => compareCheckInMonths(`${inYear}-${m}`, latest) <= 0,
    ),
  };
}

/** The month picked, or last month when the pick is this month or later. */
export function pickEarlierMonth(picked: CheckInMonth, currentMonth: CheckInMonth): CheckInMonth {
  const latest = addCheckInMonths(currentMonth, -1);
  return compareCheckInMonths(picked, latest) > 0 ? latest : picked;
}

/**
 * Where an earlier month's form goes once `saved` is saved: a month on, the way the person is
 * working (back, until a month after the last one saved is saved), or the same month at either end.
 */
export function monthAfterSave(
  saved: CheckInMonth,
  last: { month: CheckInMonth; forward: boolean } | null,
  currentMonth: CheckInMonth,
): { month: CheckInMonth; forward: boolean } {
  const moved = last === null ? 0 : compareCheckInMonths(saved, last.month);
  const forward = moved === 0 ? (last?.forward ?? false) : moved > 0;
  const next = addCheckInMonths(saved, forward ? 1 : -1);
  const outside =
    compareCheckInMonths(next, addCheckInMonths(currentMonth, -1)) > 0 ||
    compareCheckInMonths(next, EARLIEST_SNAPSHOT_MONTH) < 0;
  return { month: outside ? saved : next, forward };
}
