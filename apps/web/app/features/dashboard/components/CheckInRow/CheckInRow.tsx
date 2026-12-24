import { CalendarCheck } from "@flump/icons/web";
import type { FC } from "react";
import { CHECK_IN_ROUTE, isCheckInDue } from "~/features/snapshot/checkInDue";
import type { CheckInDueInput } from "~/features/snapshot/checkInDue";
import { formatMonth } from "~/features/snapshot/snapshotModel";
import { HomeNoticeRow } from "../HomeNoticeRow/HomeNoticeRow";

export type CheckInRowProps = CheckInDueInput;

const MONTH_KEY = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** "November" for "2026-11" (en-GB, the month name only); the key itself if it is malformed. */
export const monthName = (month: string): string => {
  const m = MONTH_KEY.exec(month);
  if (!m) {
    return month;
  }
  return new Intl.DateTimeFormat("en-GB", { month: "long", timeZone: "UTC" }).format(
    new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, 1)),
  );
};

/**
 * The one line the row says, from the saved check-ins (CH-3): when the last one was, that there
 * has been none, or (when that could not be read) which month to record.
 */
export const checkInLine = ({ currentMonth, lastCheckInMonth }: CheckInRowProps): string =>
  lastCheckInMonth
    ? `Last check-in: ${formatMonth(lastCheckInMonth)}`
    : lastCheckInMonth === null
      ? "No monthly check-in yet"
      : `Record your ${monthName(currentMonth)} balances`;

/**
 * The dashboard's way into the monthly check-in (E30, R2-4 item 5): one line and one button, drawn
 * only while this month's check-in is not done. Matter-of-fact: no streaks, no "overdue", nothing
 * that counts missed months. The heading is for screen readers; the line says the rest.
 */
export const CheckInRow: FC<CheckInRowProps> = (props) =>
  isCheckInDue(props) ? (
    <HomeNoticeRow
      action={props.partDone ? "Continue check-in" : "Start monthly check-in"}
      heading="Monthly check-in"
      icon={CalendarCheck}
      id="monthly-check-in-card"
      line={checkInLine(props)}
      to={CHECK_IN_ROUTE}
    />
  ) : null;
