/**
 * The London clock: which calendar date, month and hour it is in the UK at an instant, whatever
 * the zone of the server or the device. Every "today" in the apps is read from here.
 */

/**
 * The one UK clock formatter (scripts/check-london-dates.ts allows exactly one): date and hour
 * parts, so the calendar date and the clock hour read the same instant the same way.
 */
const londonClock = new Intl.DateTimeFormat("en-GB", {
  timeZone: "Europe/London",
  year: "numeric",
  month: "2-digit",
  day: "2-digit",
  hour: "2-digit",
  hourCycle: "h23",
});

function londonPart(parts: Array<Intl.DateTimeFormatPart>, type: Intl.DateTimeFormatPartTypes) {
  return parts.find((p) => p.type === type)?.value ?? "";
}

/** The calendar date ("YYYY-MM-DD") in the UK at the given instant. */
export function getUkCalendarDate(now: Date): string {
  const parts = londonClock.formatToParts(now);
  return `${londonPart(parts, "year")}-${londonPart(parts, "month")}-${londonPart(parts, "day")}`;
}

/** The UK calendar month of the given instant, "YYYY-MM": the month a budget counts "now". */
export function getUkMonth(now: Date): string {
  return getUkCalendarDate(now).slice(0, 7);
}

/** The hour (0 to 23) on the UK clock at the given instant: GMT in winter, BST in summer. */
export function getUkClockHour(now: Date): number {
  return Number(londonPart(londonClock.formatToParts(now), "hour"));
}

/**
 * The year, month and day numbers of `getUkCalendarDate(now)`, split on "-" as `Number` reads
 * them. That date is built as "year-month-day", so the split always has at least three parts and
 * the throw cannot be reached.
 */
export function getUkCalendarDateNumbers(now: Date): [number, number, number] {
  const date = getUkCalendarDate(now);
  const [year, month, day] = date.split("-").map(Number);
  if (year === undefined || month === undefined || day === undefined) {
    throw new Error(`Not a calendar date: ${date}`);
  }
  return [year, month, day];
}

/**
 * 12:00 UTC on the UK calendar date `months` calendar months after the UK date of `start`.
 * Always stepped from `start` itself, with the day clamped to the end of a shorter month, so
 * 31 January plus 1 is 28 (or 29) February and plus 2 is 31 March: no month is skipped. Noon
 * UTC falls on the same UK date in GMT and BST. `months` is a whole number (it may be negative).
 */
export function addUkCalendarMonths(start: Date, months: number): Date {
  const [year, month, day] = getUkCalendarDateNumbers(start);
  // Date.UTC rolls a month index past 11 or below 0 into the next or previous year. Day 0 of the
  // month after the target is the target month's last day.
  const lastDay = new Date(Date.UTC(year, month + months, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1 + months, Math.min(day, lastDay), 12));
}
