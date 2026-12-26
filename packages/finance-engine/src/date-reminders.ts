/**
 * The dates a person can ask to be reminded of (feature plan F2, owner go 22 December 2026), on its
 * own entry (`@flump/finance-engine/date-reminders`) for the phone app. Pure: it reads dates already
 * saved on accounts or for a business, and the two fixed Self Assessment payment dates, and says which day a reminder
 * falls on. It works out no amount and judges nothing: the person turns each kind on, and picks how
 * long before.
 *
 * Left out on purpose: goal and paid-off-by dates, because a goal's date passing is never pointed
 * out (E35, test N3).
 */
import { isBusinessDateDone } from "./business-money.js";
import type { BusinessDateInput } from "./business-money.js";
import { selfAssessmentBillDueDate } from "./self-assessment-page.js";
import { getUkCalendarDate, getUkTaxYearForDate } from "./uk-tax-year-calendar.js";

/** The dates in a person's own money. A business's are kept apart from it, here as everywhere. */
export const PERSONAL_DATE_KINDS = ["fixedRate", "zeroPercent", "selfAssessment"] as const;
export type PersonalDateKind = (typeof PERSONAL_DATE_KINDS)[number];

export const DATE_REMINDER_KINDS = [...PERSONAL_DATE_KINDS, "business"] as const;
export type DateReminderKind = (typeof DATE_REMINDER_KINDS)[number];

/** How long before the date, shortest first. */
export const DATE_REMINDER_LEADS = ["1w", "2w", "1m", "3m", "6m"] as const;
export type DateReminderLead = (typeof DATE_REMINDER_LEADS)[number];

/**
 * What every kind starts at when it is turned on; the person can change it. One value for them
 * all, so no kind of date looks like one to act on sooner (`fable-decider`, 22 December 2026).
 */
export const DATE_REMINDER_DEFAULT_LEAD: DateReminderLead = "1m";

/** Months, or days, taken off the date. */
const LEAD_LENGTH: Readonly<Record<DateReminderLead, { months: number } | { days: number }>> = {
  "1w": { days: 7 },
  "2w": { days: 14 },
  "1m": { months: 1 },
  "3m": { months: 3 },
  "6m": { months: 6 },
};

/** The kinds turned on, each with how long before. A kind that is off is absent. */
export type DateReminderChoices = Readonly<Partial<Record<DateReminderKind, DateReminderLead>>>;

/** The most dates of one kind that are listed and reminded of, soonest first. */
export const MAX_DATES_PER_KIND = 8;

/**
 * A date ahead. A January payment date carries the tax year its bill is for ("2025/26" on
 * 31 January 2027). July is the second payment on account and names no year.
 */
export type ReminderDate =
  | { kind: "fixedRate"; date: string }
  | { kind: "zeroPercent"; date: string }
  | { kind: "business"; date: string }
  | { kind: "selfAssessment"; date: string; payment: "january"; taxYear: string }
  | { kind: "selfAssessment"; date: string; payment: "july" };

/** The account fields a date is read from. */
export interface ReminderAccount {
  type: string;
  fixedRateEndDate?: string | null;
  promoZeroPercentUntil?: string | null;
}

const DATE_RE = /^(\d{4})-(\d{2})-(\d{2})/;

/** The date these calendar parts make, over-long and negative parts carried. Noon is the same day in the UK. */
function calendarDate(year: number, monthIndex: number, day: number): string {
  return getUkCalendarDate(new Date(Date.UTC(year, monthIndex, day, 12)));
}

/**
 * The day a reminder falls on: the date less the time before it, by the calendar. Months clamp to a
 * shorter month's last day (31 May less three months is 28 February, or 29 in a leap year).
 */
export function dateReminderDay(date: string, lead: DateReminderLead): string {
  const match = DATE_RE.exec(date);
  if (!match) {
    throw new RangeError(`Not an ISO date (YYYY-MM-DD): "${date}"`);
  }
  const [year, month, day] = [Number(match[1]), Number(match[2]), Number(match[3])];
  const length = LEAD_LENGTH[lead];
  if ("days" in length) {
    return calendarDate(year, month - 1, day - length.days);
  }
  // Day 0 of the month after the target is the target month's last day.
  const lastDay = new Date(Date.UTC(year, month - length.months, 0)).getUTCDate();
  return calendarDate(year, month - 1 - length.months, Math.min(day, lastDay));
}

/** Later than today, soonest first, each date once: two mortgages ending together are one date. */
function datesAhead(
  dates: ReadonlyArray<string | null | undefined>,
  today: string,
  most: number,
): Array<string> {
  const ahead = new Set<string>();
  for (const value of dates) {
    const date = value ? DATE_RE.exec(value)?.[0] : undefined;
    if (date !== undefined && date > today) {
      ahead.add(date);
    }
  }
  return [...ahead].sort().slice(0, most);
}

/**
 * The next 31 January and the next 31 July after today, soonest first. Two dates cover a year with
 * the app never opened; each opening moves them on. They are the same for everyone and say nothing
 * about whether the person has tax to pay.
 */
function selfAssessmentDatesAhead(today: string): Array<ReminderDate> {
  const start = Number(getUkTaxYearForDate(today).slice(0, 4));
  const dates: Array<ReminderDate> = [];
  for (const from of [start - 2, start - 1, start]) {
    const taxYear = `${from}/${String((from + 1) % 100).padStart(2, "0")}`;
    const january = selfAssessmentBillDueDate(taxYear);
    dates.push(
      { kind: "selfAssessment", date: january, payment: "january", taxYear },
      {
        kind: "selfAssessment",
        date: january.replace("-01-31", "-07-31"),
        payment: "july",
      },
    );
  }
  // Pushed in date order above.
  return dates.filter(({ date }) => date > today).slice(0, 2);
}

/** The dates of one kind still ahead of `today` ("YYYY-MM-DD", the UK date), soonest first. */
export function reminderDatesAhead(
  kind: PersonalDateKind,
  accounts: ReadonlyArray<ReminderAccount>,
  today: string,
): Array<ReminderDate> {
  if (kind === "selfAssessment") {
    return selfAssessmentDatesAhead(today);
  }
  const saved = accounts.map((account) =>
    kind === "fixedRate"
      ? isMortgage(account) && account.fixedRateEndDate
      : isCreditCard(account) && account.promoZeroPercentUntil,
  );
  return datesAhead(
    saved.map((date) => date || null),
    today,
    MAX_DATES_PER_KIND,
  ).map((date) => ({ kind, date }));
}

export const businessReminderDatesAhead = (
  dates: ReadonlyArray<BusinessDateInput>,
  today: string,
): Array<ReminderDate> =>
  datesAhead(
    dates.map((date) => (isBusinessDateDone(date) ? null : date.dueOn)),
    today,
    dates.length,
  ).map((date) => ({ kind: "business", date }));

const isMortgage = (account: ReminderAccount) => account.type === "Mortgage";
const isCreditCard = (account: ReminderAccount) => account.type === "Credit Card";

/** Whether the person has an account of the kind the date is saved on. */
export function hasReminderAccount(
  kind: "fixedRate" | "zeroPercent",
  accounts: ReadonlyArray<ReminderAccount>,
): boolean {
  return accounts.some(kind === "fixedRate" ? isMortgage : isCreditCard);
}
