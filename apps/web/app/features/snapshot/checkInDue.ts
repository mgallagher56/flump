import { isCheckInDue as isCheckInDueOn } from "@flump/finance-engine";
import { londonDateIn } from "./snapshotModel";
import type { MonthKey } from "./snapshotModel";

export const HISTORY_ROUTE = "/app/accounts/history";
/** Opens the check-in sheet on arrival. Carries no figures (no money in URLs). */
export const CHECK_IN_ROUTE = `${HISTORY_ROUTE}?checkIn=1`;

/** What Home knows about the monthly check-in (E30), for the check-in row. */
export interface CheckInDueInput {
  /** The current Europe/London month. */
  currentMonth: MonthKey;
  /**
   * The newest month with a completed monthly check-in (`snapshot_checkins`, CH-3), or null when
   * there has never been one. Undefined when it could not be read: the reminder then shows. A
   * balance saved outside the check-in (an edit, a new account) never counts.
   */
  lastCheckInMonth?: MonthKey | null;
  /** Whether a check-in is in progress (Rule B17). */
  partDone?: boolean;
  /** Today in Europe/London, "YYYY-MM-DD". Defaults to the clock (or the 1st of `currentMonth`). */
  today?: string;
  /** The saved check-in day (1 to 31), or null when none is chosen (the 1st). */
  checkInDay?: number | null;
}

/**
 * Whether the check-in is shown: never once this month's check-in is done, always before the first
 * one (or when that is unknown), otherwise from the user's check-in day (or at once if last month
 * was missed too). The rule lives in `@flump/finance-engine`.
 */
export const isCheckInDue = ({
  currentMonth,
  lastCheckInMonth,
  today,
  checkInDay = null,
}: CheckInDueInput): boolean =>
  isCheckInDueOn({
    today: today ?? londonDateIn(currentMonth),
    checkInDay,
    lastRecordedMonth: lastCheckInMonth ?? null,
  });
