import type { BillingPlan } from "@flump/api-contract";

/**
 * When a renewal needs a reminder, from the UK subscription rules in force from 1 January 2027
 * (Digital Markets, Competition and Consumers Act 2024, sections 258 and 259):
 * https://www.legislation.gov.uk/ukpga/2024/13/section/258
 * A day in text is a London calendar day, "YYYY-MM-DD".
 */

interface CalendarDay {
  year: number;
  month: number;
  date: number;
}

function parseDay(day: string): CalendarDay {
  const [year = 0, month = 1, date = 1] = day.split("-").map(Number);
  return { year, month, date };
}

function formatDay({ year, month, date }: CalendarDay): string {
  return [String(year), ...[month, date].map((part) => String(part).padStart(2, "0"))].join("-");
}

function utcDay(instant: Date): CalendarDay {
  return {
    year: instant.getUTCFullYear(),
    month: instant.getUTCMonth() + 1,
    date: instant.getUTCDate(),
  };
}

function monthsLater({ year, month, date }: CalendarDay, count: number): CalendarDay {
  const { date: lastDate, ...target } = utcDay(new Date(Date.UTC(year, month + count, 0)));
  return { ...target, date: Math.min(date, lastDate) };
}

export function addDays(day: string, count: number): string {
  const { year, month, date } = parseDay(day);
  return formatDay(utcDay(new Date(Date.UTC(year, month - 1, date + count))));
}

export function nextRenewal(renewsAt: Date, plan: BillingPlan, anchor: Date): Date {
  const { year, month, date } = monthsLater(
    { ...utcDay(renewsAt), date: anchor.getUTCDate() },
    plan === "annual" ? 12 : 1,
  );
  const next = new Date(renewsAt);
  next.setUTCFullYear(year, month - 1, date);
  return next;
}

function sixMonthsEnd(since: string): string {
  const start = parseDay(addDays(since, 1));
  const sameDate = monthsLater(start, 6);
  return sameDate.date === start.date ? addDays(formatDay(sameDate), -1) : formatDay(sameDate);
}

interface RenewalToCheck {
  plan: BillingPlan;
  paymentAfter: string;
  lastRemindedOrStarted: string;
}

export function renewalNeedsReminder(renewal: RenewalToCheck) {
  return (
    renewal.plan === "annual" || renewal.paymentAfter > sixMonthsEnd(renewal.lastRemindedOrStarted)
  );
}

export const REMINDER_DAYS = {
  reminder: { earliest: 14, latest: 1 },
  early_reminder: { earliest: 40, latest: 21 },
} as const;
