import { getUkCalendarDate, getUkClockHour } from "@flump/finance-engine";

/** `2026-12-25` as `25 December 2026`. */
export function longUkDate(isoDay: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    timeZone: "UTC",
    day: "numeric",
    month: "long",
    year: "numeric",
  }).format(new Date(`${isoDay}T12:00:00Z`));
}

/** An instant as `2 July 2026 at 00:05`, on the UK clock (always whole hours from UTC). */
export function longUkMoment(at: Date): string {
  const time = [getUkClockHour(at), at.getUTCMinutes()].map((n) => String(n).padStart(2, "0"));
  return `${longUkDate(getUkCalendarDate(at))} at ${time.join(":")}`;
}
