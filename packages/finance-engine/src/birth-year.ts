import { getUkCalendarDateNumbers } from "./uk-tax-year-calendar.js";

/** The earliest year of birth a person can save. */
export const EARLIEST_BIRTH_YEAR = 1900;

/** The year on the UK calendar, whatever zone the device clock is in. */
export const ukCalendarYear = (now: Date = new Date()): number => getUkCalendarDateNumbers(now)[0];

/** The year typed, or null for an empty field, or "invalid" for anything that cannot be saved. */
export const parseBirthYear = (text: string, currentYear: number): number | null | "invalid" => {
  const trimmed = text.trim();
  if (trimmed === "") {
    return null;
  }
  if (!/^\d{4}$/.test(trimmed)) {
    return "invalid";
  }
  const year = Number(trimmed);
  return year >= EARLIEST_BIRTH_YEAR && year <= currentYear ? year : "invalid";
};
