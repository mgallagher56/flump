import { getUkCalendarDate, getUkTaxYearForDate } from "@flump/finance-engine";

export interface LondonMonthWindow {
  monthKey: string;
  startDate: string;
  endDate: string;
  startUtc: Date;
  endUtc: Date;
}

export interface UkTaxYearDateWindow {
  taxYear: string;
  startDate: string;
  endDate: string;
}

const ONE_HOUR_MS = 3_600_000;

/** Exact UTC instant of 00:00:00 Europe/London on the 1st of (year, month [1..12]). */
function londonMonthStartUtc(year: number, month: number): Date {
  const target = `${year}-${String(month).padStart(2, "0")}-01`;
  // During BST (UTC+1), midnight Europe/London falls at 23:00Z the day before; during GMT at 00:00Z.
  const bstStart = new Date(Date.UTC(year, month - 1, 1) - ONE_HOUR_MS);
  if (getUkCalendarDate(bstStart) === target) {
    return bstStart;
  }
  return new Date(Date.UTC(year, month - 1, 1));
}

/**
 * Current Europe/London calendar month window `[startUtc, endUtc)` and inclusive `YYYY-MM-DD` bounds.
 */
export function londonMonthWindow(now: Date = new Date()): LondonMonthWindow {
  const ukDate = getUkCalendarDate(now);
  const parts = ukDate.split("-");
  const year = Number(parts[0]);
  const month = Number(parts[1]);
  const mm = String(month).padStart(2, "0");
  const monthKey = `${year}-${mm}`;
  const lastDay = new Date(Date.UTC(year, month, 0)).getUTCDate();
  const nextYear = month === 12 ? year + 1 : year;
  const nextMonth = month === 12 ? 1 : month + 1;
  return {
    monthKey,
    startDate: `${monthKey}-01`,
    endDate: `${monthKey}-${String(lastDay).padStart(2, "0")}`,
    startUtc: londonMonthStartUtc(year, month),
    endUtc: londonMonthStartUtc(nextYear, nextMonth),
  };
}

/**
 * Current UK tax year window (`6 April` to `5 April`, inclusive `YYYY-MM-DD` bounds) on the
 * Europe/London clock.
 */
export function ukTaxYearDateWindow(now: Date = new Date()): UkTaxYearDateWindow {
  const ukDate = getUkCalendarDate(now);
  const taxYear = getUkTaxYearForDate(ukDate);
  const startYear = Number(taxYear.slice(0, 4));
  return {
    taxYear,
    startDate: `${startYear}-04-06`,
    endDate: `${startYear + 1}-04-05`,
  };
}
