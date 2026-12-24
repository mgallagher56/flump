import { recordDateRangeError } from "@flump/copy/selfAssessment";
import { SUPPORTED_UK_TAX_YEARS } from "@flump/finance-engine/self-assessment";

// Web's rule (`recordDates.ts`): a record's date must fall inside the tax years the engine
// supports, so a record is never saved where no year lists it. A tax year, not money.
const FIRST_START = SUPPORTED_UK_TAX_YEARS[0].slice(0, 4);
const LAST_START = SUPPORTED_UK_TAX_YEARS.at(-1)?.slice(0, 4) ?? FIRST_START;
const LAST_END = String(Number(LAST_START) + 1);
export const EARLIEST_RECORD_DATE = `${FIRST_START}-04-06`;
export const LATEST_RECORD_DATE = `${LAST_END}-04-05`;
export const DATE_RANGE_ERROR = recordDateRangeError(Number(FIRST_START), Number(LAST_END));
