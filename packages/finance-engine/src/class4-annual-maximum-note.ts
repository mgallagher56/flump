import { figureWorkingMismatch, formatWorkingPounds, withPenceRounding } from "./figure-working.js";
import type { FigureWorkingPart } from "./figure-working.js";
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

/**
 * `class4AnnualMaximumNote` in one short line, for a working laid out line by line: the same
 * amounts and the same Class 1 assumption, fewer words. Null exactly when that note is null.
 */
export function class4AnnualMaximumShortNote(
  result: Class4AnnualMaximumNoteInput,
  opts: Class4AnnualMaximumNoteOptions = {},
): string | null {
  if (class4AnnualMaximumNote(result, opts) === null) {
    return null;
  }
  const format = { showPence: opts.showPence === true };
  const capped = formatWorkingPounds(result.seClass4NIDue, format);
  const uncapped = formatWorkingPounds(result.class4BeforeAnnualMaximum, format);
  const class1 = formatWorkingPounds(result.class1AssumedAtMainRate, format);
  return `Class 4 is capped at ${capped}, not ${uncapped}, as you also pay Class 1 on a salary. Assumes ${class1} of main-rate Class 1, from one job.`;
}

/** The parts of a tax result the Class 4 annual maximum working reads. */
export type Class4AnnualMaximumWorkingInput = Pick<
  TaxCalculationResult,
  "class4AnnualMaximumApplied" | "seClass4NIDue" | "class4AnnualMaximum"
>;

const REAL_MINUS = "−";

function pence(amount: number): string {
  return formatWorkingPounds(amount, { showPence: true });
}

/** A part the maximum adds. Its label is its key: the working is a sentence, not a list. */
function added(label: string, amount: number): FigureWorkingPart {
  return { labelKey: label, label, sign: "+", amount };
}

/** A part the maximum takes away. */
function takenAway(label: string, amount: number): FigureWorkingPart {
  return { labelKey: label, label, sign: "-", amount };
}

/**
 * Parts in pence. The first is always added (Step Two, or Step Eight or Nine in Case 3), so it
 * is written with no sign before it.
 */
function writeParts(parts: ReadonlyArray<FigureWorkingPart>): string {
  return parts
    .map((part, i) => {
      // Every part here has a label: `added`, `takenAway` and the rounding part all set one.
      const amount = `${pence(part.amount)} ${String(part.label)}`;
      if (i === 0) {
        return amount;
      }
      return `${part.sign === "-" ? REAL_MINUS : "+"} ${amount}`;
    })
    .join(" ");
}

/**
 * How a Class 4 lowered by the annual maximum is reached (SSCR 2001 reg 100(3), Cases 2 and 3),
 * written in pence from the engine's own steps (`TaxCalculationResult.class4AnnualMaximum`), so
 * its lines add up to the engine's Class 4 (`seClass4NIDue`). Working 26 adds it after
 * `class4AnnualMaximumNote`.
 *
 * - Case 2: Step Two (plus 53 weeks of Class 2 to 2023/24), less the Class 1 (and Class 2 paid),
 *   plus Steps Eight and Nine.
 * - Case 3: the Class 1 covers all of Step Two, so the maximum is Steps Eight and Nine only.
 *
 * A part rounded to the penny on its own can miss the maximum (rounded once) by a penny: that is
 * stated as rounding. Null when the maximum did not lower Class 4, in Case 1 (the maximum is then
 * Step Four itself, which never lowers Class 4 from 2024/25), when there are no lines, or when the
 * lines would not add up.
 */
export function class4AnnualMaximumWorking(result: Class4AnnualMaximumWorkingInput): string | null {
  const { case: maximumCase, steps } = result.class4AnnualMaximum;
  if (!result.class4AnnualMaximumApplied || maximumCase === 1) {
    return null;
  }
  const mainBand = `at ${steps.mainPercentText} on the ${pence(steps.step1)} between the profit limits`;
  const upperParts: Array<FigureWorkingPart> = [];
  if (steps.step8 > 0) {
    // Case 2: the profit between the limits that Step Four leaves. Case 3: all of it.
    const step8Label =
      maximumCase === 2
        ? `at ${steps.upperPercentText} on the remaining ${pence(steps.step7)} of profit`
        : `at ${steps.upperPercentText} on the ${pence(steps.step7)} of profit between the profit limits`;
    upperParts.push(added(step8Label, steps.step8));
  }
  if (steps.step9 > 0) {
    const step9Label = `at ${steps.upperPercentText} on ${pence(steps.profitsAboveUpperLimit)} of profit above the upper limit`;
    upperParts.push(added(step9Label, steps.step9));
  }

  let lead: string;
  let parts: Array<FigureWorkingPart>;
  if (maximumCase === 2) {
    lead = "The yearly maximum is";
    parts = [added(mainBand, steps.step2)];
    if (steps.class2For53Weeks > 0) {
      parts.push(added("for 53 weeks of Class 2", steps.class2For53Weeks));
    }
    parts.push(takenAway("Class 1", steps.class1AtMainRate));
    if (steps.class2Paid > 0) {
      parts.push(takenAway("Class 2 paid", steps.class2Paid));
    }
    parts.push(...upperParts);
  } else {
    const paid =
      steps.class2Paid > 0
        ? `Class 1 and Class 2 of ${pence(steps.class1AtMainRate + steps.class2Paid)} cover`
        : `Class 1 of ${pence(steps.class1AtMainRate)} covers`;
    const covered = steps.step2 + steps.class2For53Weeks;
    const coveredText =
      steps.class2For53Weeks > 0 ? `${mainBand}, with 53 weeks of Class 2` : mainBand;
    lead = `${paid} all ${pence(covered)} ${coveredText}, so the yearly maximum is`;
    parts = upperParts;
  }
  if (parts.length === 0) {
    return null;
  }
  const sum = withPenceRounding(parts, result.seClass4NIDue);
  const reconciles =
    figureWorkingMismatch({
      kind: "sum",
      figureLabel: "Class 4 annual maximum",
      parts: sum.parts,
      total: result.seClass4NIDue,
    }) === null;
  if (!reconciles) {
    return null;
  }
  const sentence = `${lead} ${writeParts(sum.parts)} = ${pence(result.seClass4NIDue)}.`;
  return sum.note === null ? sentence : `${sentence} ${sum.note}`;
}
