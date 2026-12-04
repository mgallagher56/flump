import { formatWorkingPounds } from "./figure-working.js";
import type { TaxCalculationResult } from "./tax-calculator.js";

/** The parts of a tax result the Class 4 annual maximum note reads. */
export type Class4AnnualMaximumNoteInput = Pick<
  TaxCalculationResult,
  | "class4AnnualMaximumApplied"
  | "seClass4NIDue"
  | "class4BeforeAnnualMaximum"
  | "class1AssumedAtMainRate"
>;

/** How the note writes its amounts. */
export interface Class4AnnualMaximumNoteOptions {
  /**
   * Write the amounts in pence. A working passes the same choice its sum uses
   * (`sumWorkingShowsPence`), so one working never shows one value at two roundings. Whole pounds
   * by default, as on the Tax page.
   */
  showPence?: boolean;
}

/**
 * The one sentence that explains a Class 4 lowered by the annual maximum (SSCR 2001 reg 100), and
 * the Class 1 it assumes: the engine has no input for the Class 1 actually taken, so the
 * assumption is shown, not hidden. The Tax page's workings and Self Assessment working 26 both
 * read it here. Null when the maximum did not lower Class 4, or when the lowered and the full
 * Class 4 read the same at the precision shown ("£68, not £68" explains nothing).
 */
export function class4AnnualMaximumNote(
  result: Class4AnnualMaximumNoteInput,
  opts: Class4AnnualMaximumNoteOptions = {},
): string | null {
  if (!result.class4AnnualMaximumApplied) {
    return null;
  }
  const format = { showPence: opts.showPence === true };
  const capped = formatWorkingPounds(result.seClass4NIDue, format);
  const uncapped = formatWorkingPounds(result.class4BeforeAnnualMaximum, format);
  if (capped === uncapped) {
    return null;
  }
  return `Class 4 is ${capped}, not ${uncapped}, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes ${formatWorkingPounds(result.class1AssumedAtMainRate, format)} of Class 1 at the main rate on your salary, from one job.`;
}
