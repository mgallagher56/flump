/**
 * The person's own Breathing room target (owner, 22 Dec 2026): how many months of essentials they
 * want their savings to cover. They pick the number; Flump never suggests one (copy guide 2.3).
 * This says what the target comes to in money and how much of it the money to draw on covers, from
 * the two figures Breathing room is worked out from, so the two can never disagree.
 */
import { BREATHING_ROOM_CAP_MONTHS, formatBreathingRoomFigure } from "./breathing-room-wording.js";

/** The most months a target can be: Breathing room itself reads "More than 10 years" above it. */
export const MAX_BREATHING_ROOM_TARGET_MONTHS = BREATHING_ROOM_CAP_MONTHS;

/** True for a target Flump keeps: a whole number of months from 1 to the most. */
export function isBreathingRoomTarget(value: unknown): value is number {
  return (
    typeof value === "number" &&
    Number.isInteger(value) &&
    value >= 1 &&
    value <= MAX_BREATHING_ROOM_TARGET_MONTHS
  );
}

/** The target a saved profile holds, or null when none is set or what is there is not one. */
export function savedBreathingRoomTarget(profile: unknown): number | null {
  if (typeof profile !== "object" || profile === null) {
    return null;
  }
  const months = "breathingRoomTargetMonths" in profile ? profile.breathingRoomTargetMonths : null;
  return isBreathingRoomTarget(months) ? months : null;
}

/** Breathing room's own figures the target is worked out from (`MonthsOfCover`). */
export interface BreathingRoomTargetBasis {
  liquidCash: number;
  /** Drawn from savings a month: essential spending less any income kept. */
  monthlyFromSavings: number;
  keptIncome: number;
  coveredByIncome: boolean;
}

export type BreathingRoomTarget =
  /** The income kept covers all essential spending, so the target comes to no amount. */
  | { status: "covered-by-income" }
  | {
      status: "amount";
      /** The months at what is drawn from savings each month, in whole pounds. */
      amount: number;
      /** The money to draw on, in whole pounds. */
      held: number;
      /** What the amount is over the money to draw on; 0 once it is covered. */
      difference: number;
      covered: boolean;
      /** How much of the amount is held, 0 to 100, rounded down: 100 only once covered. */
      percent: number;
      monthly: number;
      incomeKept: boolean;
    };

/**
 * The target in money. Every figure is in whole pounds before it is compared, so the difference
 * shown is always the two amounts shown taken from each other.
 */
export function selectBreathingRoomTarget(
  months: number,
  basis: BreathingRoomTargetBasis,
): BreathingRoomTarget {
  if (basis.coveredByIncome) {
    return { status: "covered-by-income" };
  }
  const amount = Math.round(months * basis.monthlyFromSavings);
  const held = Math.round(Math.max(0, basis.liquidCash));
  const covered = held >= amount;
  return {
    status: "amount",
    amount,
    held,
    difference: covered ? 0 : amount - held,
    covered,
    percent: covered ? 100 : Math.floor((held * 100) / amount),
    monthly: basis.monthlyFromSavings,
    incomeKept: basis.keptIncome > 0,
  };
}

/** The target as Breathing room words months: "6 months", "1 year", "1 year 6 months". */
export const breathingRoomTargetLabel = (months: number): string =>
  formatBreathingRoomFigure(months);
