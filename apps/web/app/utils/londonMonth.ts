import { getUkCalendarDate } from "@flump/format";

/** "YYYY-MM". */
export type MonthKey = string;

export const MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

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

/**
 * The Europe/London calendar month of `now`, matching the backend's month key (E30 D3). The one
 * month helper for every page: the device's own clock is never used for "this month" (CH-8).
 */
export function londonMonth(now: Date = new Date()): MonthKey {
  const parts = new Intl.DateTimeFormat("en-GB", {
    timeZone: "Europe/London",
    year: "numeric",
    month: "2-digit",
  }).formatToParts(now);
  const year = parts.find((p) => p.type === "year")?.value ?? "1970";
  const month = parts.find((p) => p.type === "month")?.value ?? "01";
  return `${year}-${month}`;
}

/** The London month of `now` as numbers: month 1 to 12 and the year. */
export interface MonthParts {
  month: number;
  year: number;
}

export function londonMonthParts(now: Date = new Date()): MonthParts {
  const key = londonMonth(now);
  return { year: Number(key.slice(0, 4)), month: Number(key.slice(5, 7)) };
}

/** Today's Europe/London calendar date, "YYYY-MM-DD" (the check-in day rules compare it). */
export function londonDate(now: Date = new Date()): string {
  return getUkCalendarDate(now);
}
