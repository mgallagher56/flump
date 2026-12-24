/**
 * A buy-to-let mortgage's rates between dates (owner, 20 Dec 2026, web app feedback A13): the
 * shape and the one saving rule. No imports, so the API contract can check a write with the same
 * rule without bringing the tax engine into the web app's first load.
 */

/**
 * A rate the mortgage charged from one date to another, both days included (owner, 20 Dec 2026:
 * "allow setting the mortgage rate start and end dates so this can be accurate for mortgage rate
 * changes during the year"). Stored on the account (`accounts.rate_periods`); a day no period
 * covers takes the account's own rate.
 */
export interface MortgageRatePeriod {
  /** YYYY-MM-DD, the first day at this rate. */
  startDate: string;
  /** YYYY-MM-DD, the last day at this rate. */
  endDate: string;
  /** The yearly rate, in per cent. */
  ratePct: number;
}

const ISO_DATE_PATTERN = /^(\d{4})-(\d{2})-(\d{2})$/;

const isLeapYear = (year: number) => (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;

/** Days in a calendar month (month 1 to 12), by the Gregorian rule. No clock or time zone. */
export function daysInMonth(year: number, month: number): number {
  if (month === 2) {
    return isLeapYear(year) ? 29 : 28;
  }
  return [4, 6, 9, 11].includes(month) ? 30 : 31;
}

/** A real calendar date in YYYY-MM-DD form. */
export function isCalendarDate(value: string): boolean {
  const match = ISO_DATE_PATTERN.exec(value);
  if (!match) {
    return false;
  }
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  return month >= 1 && month <= 12 && day >= 1 && day <= daysInMonth(year, month);
}

/**
 * Why a list of rate periods cannot be saved, or null when it can: each needs real start and end
 * dates with the start on or before the end, a rate from 0 to 100, and no two may share a day
 * (a day at two rates has no one answer). The backend and the web form check with this one rule.
 */
export function ratePeriodsProblem(
  periods: ReadonlyArray<MortgageRatePeriod>,
): "date" | "order" | "rate" | "overlap" | null {
  for (const p of periods) {
    if (!isCalendarDate(p.startDate) || !isCalendarDate(p.endDate)) {
      return "date";
    }
    if (p.startDate > p.endDate) {
      return "order";
    }
    if (!Number.isFinite(p.ratePct) || p.ratePct < 0 || p.ratePct > 100) {
      return "rate";
    }
  }
  const sorted = [...periods].sort((a, b) => (a.startDate < b.startDate ? -1 : 1));
  for (let i = 1; i < sorted.length; i++) {
    // ISO dates compare as strings. Sharing an end and a start day is an overlap of one day.
    if ((sorted[i]?.startDate ?? "") <= (sorted[i - 1]?.endDate ?? "")) {
      return "overlap";
    }
  }
  return null;
}

/** A rate as typed: blank fields stay blank rather than turning into 0 or a date. */
export interface RatePeriodDraft {
  ratePct: number | null;
  startDate: string;
  endDate: string;
}

export type RatePeriodDraftProblem =
  | "incomplete"
  | NonNullable<ReturnType<typeof ratePeriodsProblem>>;

/**
 * The typed rates as the periods to save, earliest first, or why they cannot be saved. Wholly blank
 * rows are dropped, so an untouched row never blocks a save.
 */
export function ratePeriodsFromDrafts(
  drafts: ReadonlyArray<RatePeriodDraft>,
): { periods: Array<MortgageRatePeriod> } | { problem: RatePeriodDraftProblem } {
  const periods: Array<MortgageRatePeriod> = [];
  for (const { ratePct, startDate, endDate } of drafts) {
    if (ratePct === null && startDate === "" && endDate === "") {
      continue;
    }
    if (ratePct === null || startDate === "" || endDate === "") {
      return { problem: "incomplete" };
    }
    periods.push({ startDate, endDate, ratePct });
  }
  const problem = ratePeriodsProblem(periods);
  return problem === null
    ? { periods: periods.sort((a, b) => (a.startDate < b.startDate ? -1 : 1)) }
    : { problem };
}
