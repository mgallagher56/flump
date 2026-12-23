/**
 * Counting between saved months. In a file of its own so that a page which only counts months, as
 * Self Assessment's tax pot does, does not load the whole check-in with it.
 */

/** "YYYY-MM". */
export type CheckInMonth = string;

export const CHECK_IN_MONTH_RE = /^(\d{4})-(0[1-9]|1[0-2])$/;

/** Whole months from `from` to `to` ("2026-09" to "2026-11" is 2), or NaN for a bad key. */
export function monthsBetween(from: CheckInMonth, to: CheckInMonth): number {
  const a = CHECK_IN_MONTH_RE.exec(from);
  const b = CHECK_IN_MONTH_RE.exec(to);
  if (!a || !b) {
    return Number.NaN;
  }
  return Number(b[1]) * 12 + Number(b[2]) - (Number(a[1]) * 12 + Number(a[2]));
}
