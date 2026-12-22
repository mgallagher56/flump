import { getUkCalendarDate } from "@flump/finance-engine";

export const DAY_MS = 24 * 60 * 60 * 1000;

/** A rate from this many days before is near enough to start from. */
export const NEAR_ENOUGH_DAYS = 7;

/** The day ("YYYY-MM-DD") so many days before. Midnight UTC is the same day in London all year. */
export const daysBefore = (day: string, days: number): string =>
  getUkCalendarDate(new Date(Date.parse(day) - days * DAY_MS));
