import { isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import type { TakeHome } from "./picture/selectors/take-home.js";
import { roundPence } from "./uk-tax-year.js";

/**
 * How often a person is paid, and whether their pay is a set salary or an hourly rate. The yearly
 * salary before tax (`user_profiles.annual_salary`) stays the one figure take-home, tax, pension,
 * budget and forecasts read; these turn other ways of being paid into that figure and back.
 */

/**
 * How often pay arrives. "four-weekly" is every 4 weeks (13 pay days a year), not monthly, and
 * "twice-monthly" is 2 pay days in every month (24), not every 2 weeks (26).
 */
export const PAY_FREQUENCIES = [
  "monthly",
  "twice-monthly",
  "four-weekly",
  "fortnightly",
  "weekly",
] as const;
export type PayFrequency = (typeof PAY_FREQUENCIES)[number];

/**
 * The frequencies the API's `payFrequency` may hold. An installed phone app refuses a profile with
 * any other value, so pay twice a month goes as "monthly" with `paidTwiceAMonth` beside it: an app
 * that does not know the second field shows the same yearly and monthly figures, which are right.
 */
export const API_PAY_FREQUENCIES = [
  "monthly",
  "four-weekly",
  "fortnightly",
  "weekly",
] as const satisfies ReadonlyArray<PayFrequency>;
export type ApiPayFrequency = (typeof API_PAY_FREQUENCIES)[number];

/** How often pay arrives, as the API's two fields hold it. */
export interface ApiPayFrequencyFields {
  payFrequency: ApiPayFrequency;
  paidTwiceAMonth: boolean;
}

/** A set salary, or an hourly rate times the hours worked. */
export const PAY_BASES = ["salary", "hourly"] as const;
export type PayBasis = (typeof PAY_BASES)[number];

/**
 * Pay days in a year for each frequency: 12 months, 2 in each of 12 months, 13 four-week periods,
 * 26 fortnights, 52 weeks.
 */
export const PAY_DAYS_A_YEAR: Readonly<Record<PayFrequency, number>> = {
  monthly: 12,
  "twice-monthly": 24,
  "four-weekly": 13,
  fortnightly: 26,
  weekly: 52,
};

/**
 * Weeks counted in a year of hourly pay. 52 whole weeks, as payroll counts them; the odd extra day
 * (a 53rd weekly pay day every few years) is left out, so a year's figure is a ballpark.
 */
export const WEEKS_A_YEAR = 52;

/**
 * The highest hourly rate Flump accepts: £1,000,000. At every hour of the week that is £8.7 billion
 * a year, still inside the 10 billion every saved amount stays below.
 */
export const MAX_HOURLY_RATE = 1_000_000;

/**
 * The highest pay for one pay day Flump accepts: £100,000,000. With 52 pay days that is £5.2 billion
 * a year, inside the 10 billion every saved amount stays below.
 */
export const MAX_PAY_DAY_AMOUNT = 100_000_000;

/** The most hours in a week Flump accepts: every hour of a 7-day week. */
export const MAX_HOURS_A_WEEK = 168;

/** Yearly pay before tax from an hourly rate and the hours worked in a usual week, to the penny. */
export function annualPayFromHourlyRate(hourlyRate: number, hoursAWeek: number): number {
  if (!Number.isFinite(hourlyRate) || !Number.isFinite(hoursAWeek)) {
    return 0;
  }
  return roundPence(Math.max(0, hourlyRate) * Math.max(0, hoursAWeek) * WEEKS_A_YEAR);
}

/** One pay day's share of a yearly amount, to the penny. */
export function amountPerPayDay(annual: number, frequency: PayFrequency): number {
  if (!Number.isFinite(annual)) {
    return 0;
  }
  return roundPence(annual / PAY_DAYS_A_YEAR[frequency]);
}

/** A yearly amount from what arrives on one pay day, to the penny. */
export function annualFromPayDay(amount: number, frequency: PayFrequency): number {
  if (!Number.isFinite(amount)) {
    return 0;
  }
  return roundPence(amount * PAY_DAYS_A_YEAR[frequency]);
}

/** Whether a saved frequency is one Flump knows; anything else reads as monthly. */
export function payFrequencyOrMonthly(value: unknown): PayFrequency {
  return PAY_FREQUENCIES.find((frequency) => frequency === value) ?? "monthly";
}

/** A frequency as the API's two fields (see API_PAY_FREQUENCIES). */
export function apiPayFrequency(frequency: PayFrequency): ApiPayFrequencyFields {
  return frequency === "twice-monthly"
    ? { payFrequency: "monthly", paidTwiceAMonth: true }
    : { payFrequency: frequency, paidTwiceAMonth: false };
}

/** The frequency the API's two fields hold; a profile with neither is monthly. */
export function payFrequencyFromApi(
  fields: { payFrequency?: unknown; paidTwiceAMonth?: unknown } | null | undefined,
): PayFrequency {
  const frequency = payFrequencyOrMonthly(fields?.payFrequency);
  return frequency === "monthly" && fields?.paidTwiceAMonth === true ? "twice-monthly" : frequency;
}

/**
 * How much of the hours log the average reads: the most recent logs, by date, until they cover
 * 13 weeks (91 days). A quarter smooths out a short or long week, and older logs drop out as
 * newer ones come in. It counts logged days, not days on the calendar: the salary is stored, so
 * an average that moved with today's date would go stale between saves. With gaps in the log,
 * the newest logs still set the pay, however old.
 */
export const HOURS_LOG_WINDOW_DAYS = 91;

/** One logged stretch of work: a week or a month, its first and last day (ISO dates) and the hours. */
export interface LoggedHours {
  periodStart: string;
  periodEnd: string;
  hours: number;
}

const DAY_MS = 86_400_000;

/** Days in a logged stretch, both ends counted; 0 when the dates do not read as dates. */
export function daysInPeriod(periodStart: string, periodEnd: string): number {
  const start = Date.parse(`${periodStart}T00:00:00Z`);
  const end = Date.parse(`${periodEnd}T00:00:00Z`);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end < start) {
    return 0;
  }
  return Math.round((end - start) / DAY_MS) + 1;
}

/**
 * The average hours a week across the most recent logs, newest first, until they cover
 * HOURS_LOG_WINDOW_DAYS (the log that crosses the line counts whole). Hours over days times 7, to
 * 2 decimal places, so a month counts by its days and a short month weighs less. Null with no logs.
 */
export function averageLoggedHoursAWeek(logs: ReadonlyArray<LoggedHours>): number | null {
  const newestFirst = [...logs].sort((a, b) => b.periodEnd.localeCompare(a.periodEnd));
  let days = 0;
  let hours = 0;
  for (const log of newestFirst) {
    if (days >= HOURS_LOG_WINDOW_DAYS) {
      break;
    }
    const logDays = daysInPeriod(log.periodStart, log.periodEnd);
    if (logDays === 0 || !Number.isFinite(log.hours)) {
      continue;
    }
    days += logDays;
    hours += Math.max(0, log.hours);
  }
  if (days === 0) {
    return null;
  }
  // roundPence rounds to 2 decimal places, the same places hours are saved with.
  return roundPence((hours / days) * 7);
}

/**
 * The yearly salary a profile's hourly answers set, or null when they do not set one: the basis is
 * a salary, or the rate or the hours are missing. The hours are the average from the hours log when
 * there is one, otherwise the usual hours. The profile write saves this into `annual_salary`, so
 * every page keeps reading the one salary figure.
 */
export function salaryFromHourlyAnswers(answers: {
  payBasis: PayBasis;
  hourlyRate: number | null;
  usualHoursAWeek: number | null;
  loggedHoursAWeek?: number | null;
}): number | null {
  if (answers.payBasis !== "hourly") {
    return null;
  }
  const hoursAWeek = answers.loggedHoursAWeek ?? answers.usualHoursAWeek;
  if (answers.hourlyRate === null || hoursAWeek === null) {
    return null;
  }
  return annualPayFromHourlyRate(answers.hourlyRate, hoursAWeek);
}

/** What one pay day brings, for someone not paid monthly. Whole pounds, as the monthly figures. */
export interface PayDayFigures {
  frequency: Exclude<PayFrequency, "monthly">;
  /** Pay days a year: 13, 24, 26 or 52. */
  payDays: number;
  /** The estimated take-home pay on one pay day: the yearly take-home over the pay days. */
  takeHome: number;
}

/**
 * Take-home pay on one pay day, for the Pay page on web and phone. Null when the person is paid
 * monthly (the page's monthly figures already are pay day figures) or there is no take-home
 * figure. The yearly take-home is split evenly: payroll works tax out pay day by pay day, so a real
 * payslip can differ by a few pounds.
 */
export function selectPayDayFigures(
  takeHome: Figure<Pick<TakeHome, "annual">>,
  frequency: PayFrequency,
): PayDayFigures | null {
  if (frequency === "monthly" || !isFigureKnown(takeHome)) {
    return null;
  }
  const payDays = PAY_DAYS_A_YEAR[frequency];
  return { frequency, payDays, takeHome: Math.round(takeHome.value.annual / payDays) };
}

/** A logged stretch is a week (7 days from its first day) or a calendar month. */
export type HoursStretchKind = "week" | "month";

/** A stretch's first and last day, ISO dates, both counted. */
export interface HoursStretch {
  periodStart: string;
  periodEnd: string;
}

const pad2 = (n: number) => String(n).padStart(2, "0");

/** An ISO date from a UTC midnight, by its UTC calendar fields (never the device clock). */
const isoDay = (ms: number): string => {
  const d = new Date(ms);

  return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
};
const utcMs = (iso: string): number => Date.parse(`${iso}T00:00:00Z`);

/**
 * The first and last day of a stretch to log: a week runs 7 days from the day picked; a month is
 * the calendar month the day falls in. ISO dates in, ISO dates out, on the calendar only (no clock).
 */
export function hoursStretch(kind: HoursStretchKind, day: string): HoursStretch {
  if (kind === "week") {
    return { periodStart: day, periodEnd: isoDay(utcMs(day) + 6 * DAY_MS) };
  }
  return monthStretch(day);
}

/** The calendar month holding `day` (an ISO date), from its first day to its last. */
function monthStretch(day: string): HoursStretch {
  const [year = "", month = ""] = day.split("-");
  const first = `${year}-${month}-01`;
  const next = new Date(utcMs(first));
  next.setUTCMonth(next.getUTCMonth() + 1);
  return { periodStart: first, periodEnd: isoDay(next.getTime() - DAY_MS) };
}

/**
 * The first days of the months that have ended by `today` (an ISO date), newest first: this month
 * only on its last day. The hours log takes only hours already worked, so a month still under way
 * is never offered (its hours so far over all its days would pull the pay down).
 */
export function finishedMonthStarts(today: string, count: number): Array<string> {
  const current = monthStretch(today);
  const start = new Date(utcMs(current.periodStart));
  const skip = current.periodEnd === today ? 0 : 1;
  return Array.from({ length: Math.max(0, count) }, (_, i) => {
    const d = new Date(start.getTime());
    d.setUTCMonth(d.getUTCMonth() - i - skip);
    return isoDay(d.getTime());
  });
}

/** The latest first day of a week that has ended by `today` (an ISO date): six days before it. */
export function latestWeekStart(today: string): string {
  return isoDay(utcMs(today) - 6 * DAY_MS);
}

/** True when a stretch has ended by `today` (ISO dates): the server refuses one still to come. */
export function stretchHasEnded(stretch: HoursStretch, today: string): boolean {
  return stretch.periodEnd <= today;
}

const DAY_MONTH = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  timeZone: "UTC",
});
const DAY_MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "short",
  year: "numeric",
  timeZone: "UTC",
});
const MONTH_YEAR = new Intl.DateTimeFormat("en-GB", {
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

/** A month's name and year, as the hours log names it ("December 2026"). */
export function formatMonthStart(periodStart: string): string {
  return MONTH_YEAR.format(utcMs(periodStart));
}

/**
 * A stretch's name in the hours log, the same on web and phone: "December 2026" for a whole
 * calendar month, otherwise "7 Dec to 13 Dec 2026" (the year once when both ends share it).
 */
export function formatHoursStretch(periodStart: string, periodEnd: string): string {
  const whole = monthStretch(periodStart);
  if (whole.periodStart === periodStart && whole.periodEnd === periodEnd) {
    return formatMonthStart(periodStart);
  }
  const sameYear = periodStart.slice(0, 4) === periodEnd.slice(0, 4);
  const from = (sameYear ? DAY_MONTH : DAY_MONTH_YEAR).format(utcMs(periodStart));
  return `${from} to ${DAY_MONTH_YEAR.format(utcMs(periodEnd))}`;
}
