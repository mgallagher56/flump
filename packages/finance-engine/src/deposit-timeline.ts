import { monthlyRateFromAer } from "./savings-interest.js";

/** Longest search for "Time to a target", in months (50 years, as the forecast's goal search). */
export const DEPOSIT_SEARCH_MONTHS = 600;

export interface DepositTimelineInput {
  /** The deposit the user is modelling, in pounds. */
  target: number;
  /** What is saved already, in pounds. */
  starting: number;
  /** Saved each month, in pounds. */
  monthly: number;
  /**
   * Growth a year as an AER, in percent, compounded monthly at its monthly equivalent (the same
   * basis as `projectCompoundSavings`). 0, a negative or a missing rate counts no interest.
   */
  annualRatePct?: number;
  /** The longest search, in months. Defaults to `DEPOSIT_SEARCH_MONTHS`. */
  maxMonths?: number;
}

export type DepositTimelineResult =
  | { status: "reached" }
  | { status: "not-reachable" }
  | { status: "not-within"; maxMonths: number }
  | { status: "months"; months: number };

/**
 * Whole months of saving until a target is met (E32), with interest at `annualRatePct` added
 * each month before that month's saving (owner, 20 December 2026: "Time to a target" counts
 * interest at the accounts' rates). No bonus and no inflation. An illustration only; Flump never
 * suggests a target.
 *
 * - `reached`: the starting amount already meets the target.
 * - `not-reachable`: nothing is saved each month and nothing grows (no rate, or nothing to grow).
 * - `not-within`: the target is not met within `maxMonths`.
 */
export function monthsToTarget({
  target,
  starting,
  monthly,
  annualRatePct = 0,
  maxMonths = DEPOSIT_SEARCH_MONTHS,
}: DepositTimelineInput): DepositTimelineResult {
  if (!Number.isFinite(target) || !Number.isFinite(starting)) {
    return { status: "not-reachable" };
  }
  if (starting >= target) {
    return { status: "reached" };
  }
  const saving = Number.isFinite(monthly) && monthly > 0 ? monthly : 0;
  const monthlyRate = monthlyRateFromAer(annualRatePct);
  if (saving <= 0 && (monthlyRate <= 0 || starting <= 0)) {
    return { status: "not-reachable" };
  }
  // Month by month: that month's interest (none at 0%), then that month's saving. At 0% this is
  // the months of saving rounded up, as before interest counted.
  let balance = starting;
  for (let months = 1; months <= maxMonths; months += 1) {
    balance = balance * (1 + monthlyRate) + saving;
    if (balance >= target) {
      return { status: "months", months };
    }
  }
  return { status: "not-within", maxMonths };
}
