/**
 * The words of the person's own Breathing room target (owner, 22 Dec 2026), shown by web and the
 * phone in Budget's "How long your money lasts".
 *
 * Copy guide rules: plain en-GB, sentence case, no exclamation marks or em dashes. Flump sets no
 * target and suggests none (2.3), says the same words for every size (2.5), and states a difference
 * as a figure, never as something missed or behind (E35 N3).
 */
import {
  breathingRoomTargetLabel,
  MAX_BREATHING_ROOM_TARGET_MONTHS,
} from "@flump/finance-engine/budget";
import type { BreathingRoomTarget } from "@flump/finance-engine/budget";
import { formatCurrency } from "@flump/format";
import { SAVE_FAILED } from "./conflict.js";

export const BREATHING_ROOM_TARGET = {
  title: "Your target",
  intro: "Choose how many months of essentials you want your savings to cover.",
  set: "Set a target",
  change: "Change target",
  remove: "Remove target",
  field: "Months of essentials",
  fieldHint: `A whole number from 1 to ${MAX_BREATHING_ROOM_TARGET_MONTHS}.`,
  invalid: `Enter a whole number from 1 to ${MAX_BREATHING_ROOM_TARGET_MONTHS}.`,
  save: "Save target",
  cancel: "Cancel",
  saved: "Target saved.",
  removed: "Target removed.",
  saveFailed: SAVE_FAILED,
  /** A saved target while the budget has no essential spending to work it out from. */
  noFigure: "The amount shows once your budget has essential spending.",
  coveredByIncome:
    "The income you keep covers your essential spending, so nothing is drawn from your savings.",
  coversIt: "The money you have to draw on covers this.",
} as const;

/** Added to the closed section's summary: "Your target: 6 months." */
export const targetSummary = (months: number): string =>
  `${BREATHING_ROOM_TARGET.title}: ${breathingRoomTargetLabel(months)}.`;

/** To the penny when there are pence, so the months times it is the amount shown. */
const monthlyText = (value: number): string =>
  formatCurrency(value, undefined, { fractionDigits: Number.isInteger(value) ? 0 : 2 });

type TargetAmount = Extract<BreathingRoomTarget, { status: "amount" }>;

/** Beside the bar: "£8,200 of £9,690". Past the target, all the money to draw on still shows. */
export const targetProgress = (target: TargetAmount): string =>
  `${formatCurrency(target.held)} of ${formatCurrency(target.amount)}`;

/** The sentences under the bar: what the amount is made of, then how it compares. */
export function targetLines(months: number, target: BreathingRoomTarget): Array<string> {
  if (target.status === "covered-by-income") {
    return [BREATHING_ROOM_TARGET.coveredByIncome];
  }
  const basis = `${breathingRoomTargetLabel(months)} at ${monthlyText(target.monthly)} a month`;
  return [
    target.incomeKept
      ? `${basis} of essentials, after the income you keep.`
      : `${basis} of essentials.`,
    target.covered
      ? BREATHING_ROOM_TARGET.coversIt
      : `That is ${formatCurrency(target.difference)} more than the money you have to draw on now.`,
  ];
}
