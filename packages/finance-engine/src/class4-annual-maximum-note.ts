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

/**
 * The one sentence that explains a Class 4 lowered by the annual maximum (SSCR 2001 reg 100), and
 * the Class 1 it assumes: the engine has no input for the Class 1 actually taken, so the
 * assumption is shown, not hidden. The Tax page's workings and Self Assessment working 26 both
 * read it here. Null when the maximum did not lower Class 4.
 */
export function class4AnnualMaximumNote(result: Class4AnnualMaximumNoteInput): string | null {
  if (!result.class4AnnualMaximumApplied) {
    return null;
  }
  return `Class 4 is ${formatWorkingPounds(result.seClass4NIDue)}, not ${formatWorkingPounds(result.class4BeforeAnnualMaximum)}, because National Insurance has a yearly maximum when you also pay Class 1 on a salary. This assumes ${formatWorkingPounds(result.class1AssumedAtMainRate)} of Class 1 at the main rate on the salary above, from one job.`;
}
