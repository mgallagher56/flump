/**
 * Fails when the next UK tax year's rates are not in the engine in time (E22).
 * Exit: 0 ok, 1 fail, 3 warn. TAX_CALENDAR_NOW (ISO instant) overrides the clock for tests.
 * Needs `packages/format` built (`bun run build` there on a fresh clone; CI's lint job does it).
 * See docs/runbooks/tax-year-update.md.
 */
import {
  PROVISIONAL_UK_TAX_YEARS,
  SUPPORTED_UK_TAX_YEARS,
} from "../packages/finance-engine/src/types";
import { getUkCalendarDate, getUkTaxYearForDate } from "../packages/finance-engine/src/uk-tax-year";
import { evaluateTaxYearCalendar, exitCodeFor } from "./lib/tax-year-calendar";

const now = process.env.TAX_CALENDAR_NOW ? new Date(process.env.TAX_CALENDAR_NOW) : new Date();
const ukDate = getUkCalendarDate(now);
const result = evaluateTaxYearCalendar(
  ukDate,
  getUkTaxYearForDate(ukDate),
  // A provisional year (announced, not yet law: 2027/28) must be confirmed by 1 April of the year
  // it starts (the default), so the guard warns from 15 March and fails from then on.
  SUPPORTED_UK_TAX_YEARS.map((year) => ({
    year,
    status: (PROVISIONAL_UK_TAX_YEARS as ReadonlyArray<string>).includes(year)
      ? ("provisional" as const)
      : ("confirmed" as const),
  })),
);

const head = `Tax-year calendar guard (${ukDate}): ${result.level}`;
console.log(result.messages.length ? `${head}\n${result.messages.join("\n")}` : head);
process.exit(exitCodeFor(result.level));
