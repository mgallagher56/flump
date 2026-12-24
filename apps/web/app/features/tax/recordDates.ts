import { recordDateRangeError } from "@flump/copy/selfAssessment";
import { SUPPORTED_UK_TAX_YEARS } from "@flump/finance-engine";

// The page lists records by tax year and offers only the years the engine supports, so a record
// dated outside them could be saved and then never shown. Its date must fall inside them.
const firstStart = Number(SUPPORTED_UK_TAX_YEARS[0].slice(0, 4));
const lastStart = Number(SUPPORTED_UK_TAX_YEARS.at(-1).slice(0, 4));
/** The first and last days of the supported tax years, as ISO dates. */
export const EARLIEST_RECORD_DATE = `${firstStart}-04-06`;
export const LATEST_RECORD_DATE = `${lastStart + 1}-04-05`;
export const RECORD_DATE_RANGE_ERROR = recordDateRangeError(firstStart, lastStart + 1);
