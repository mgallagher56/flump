import { isFigureKnown } from "./picture/figure.js";
import type { Figure } from "./picture/figure.js";
import type { TakeHome } from "./picture/selectors/take-home.js";
import { roundPence } from "./uk-tax-year.js";

/**
 * How often a person is paid, and whether their pay is a set salary or an hourly rate. The yearly
 * salary before tax (`user_profiles.annual_salary`) stays the one figure take-home, tax, pension,
 * budget and forecasts read; these turn other ways of being paid into that figure and back.
 */

/** How often pay arrives. "four-weekly" is every 4 weeks (13 pay days a year), not monthly. */
export const PAY_FREQUENCIES = ["monthly", "four-weekly", "fortnightly", "weekly"] as const;
export type PayFrequency = (typeof PAY_FREQUENCIES)[number];

/** A set salary, or an hourly rate times the hours worked. */
export const PAY_BASES = ["salary", "hourly"] as const;
export type PayBasis = (typeof PAY_BASES)[number];

/** Pay days in a year for each frequency: 12 months, 13 four-week periods, 26 fortnights, 52 weeks. */
export const PAY_DAYS_A_YEAR: Readonly<Record<PayFrequency, number>> = {
  monthly: 12,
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

/**
 * The yearly salary a profile's hourly answers set, or null when they do not set one: the basis is
 * a salary, or the rate or the usual hours are missing. The profile write saves this into
 * `annual_salary`, so every page keeps reading the one salary figure.
 */
export function salaryFromHourlyAnswers(answers: {
  payBasis: PayBasis;
  hourlyRate: number | null;
  usualHoursAWeek: number | null;
}): number | null {
  if (answers.payBasis !== "hourly") {
    return null;
  }
  if (answers.hourlyRate === null || answers.usualHoursAWeek === null) {
    return null;
  }
  return annualPayFromHourlyRate(answers.hourlyRate, answers.usualHoursAWeek);
}

/** What arrives on one pay day, for someone not paid monthly. Whole pounds, as the monthly figures. */
export interface PayDayFigures {
  frequency: Exclude<PayFrequency, "monthly">;
  /** Pay days a year: 13, 26 or 52. */
  payDays: number;
  /** The estimated take-home pay on one pay day: the yearly take-home over the pay days. */
  takeHome: number;
  /** Pay before tax on one pay day, or null when take-home was typed (no salary saved). */
  payBeforeTax: number | null;
}

/**
 * Take-home and pay before tax on one pay day, for the Pay page on web and phone. Null when the
 * person is paid monthly (the page's monthly figures already are pay day figures) or there is no
 * take-home figure. The yearly take-home is split evenly: payroll works tax out pay day by pay day,
 * so a real payslip can differ by a few pounds.
 */
export function selectPayDayFigures(
  takeHome: Figure<Pick<TakeHome, "basis" | "annual">>,
  frequency: PayFrequency,
  annualSalary: number | null,
): PayDayFigures | null {
  if (frequency === "monthly" || !isFigureKnown(takeHome)) {
    return null;
  }
  const payDays = PAY_DAYS_A_YEAR[frequency];
  const salary = takeHome.value.basis === "worked-out" ? annualSalary : null;
  return {
    frequency,
    payDays,
    takeHome: Math.round(takeHome.value.annual / payDays),
    payBeforeTax: salary !== null && salary > 0 ? Math.round(salary / payDays) : null,
  };
}
