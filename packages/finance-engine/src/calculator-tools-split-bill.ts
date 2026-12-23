/**
 * The "Split a bill" calculator: one bill, an optional tip, shared equally. For a trip or a flat,
 * where costs run on and people pay each other back, the sums are in `split-costs.ts`.
 *
 * Every sum is in whole pennies, so the parts always add up to the total exactly.
 */
import { floorAtZero, holdAtLimit } from "./calculator-tools.js";
import type { ToolLimit } from "./calculator-tools.js";

export const SPLIT_BILL_LIMITS = {
  bill: { min: 0, max: 5000, step: 1 },
  tipPercent: { min: 0, max: 30, step: 0.5 },
  people: { min: 2, max: 50, step: 1 },
} as const satisfies Record<string, ToolLimit>;

/** Starting values: examples, never anyone's saved figures. */
export const SPLIT_BILL_EXAMPLE = { bill: 80, tipPercent: 0, people: 4 } as const;

export interface SplitBillToolInput {
  bill: number | null;
  tipPercent: number | null;
  people: number | null;
}

export interface SplitBillTool {
  /** Whole people, from 2 to 50. An empty entry reads as 2. */
  people: number;
  tip: number;
  /** The bill with the tip. */
  total: number;
  /** What everyone pays, before the odd pennies. */
  each: number;
  /** How many people pay one penny more than `each`, so the parts add up to `total`. */
  payOneMore: number;
}

/** An empty bill or tip counts as 0. The tip is to the nearest penny, half a penny up. */
export function splitBillTool(input: SplitBillToolInput): SplitBillTool {
  const people = holdAtLimit(Math.round(input.people ?? 0), SPLIT_BILL_LIMITS.people);
  const bill = Math.round(floorAtZero(input.bill) * 100);
  const tip = Math.round((bill * Math.round(floorAtZero(input.tipPercent) * 100)) / 10_000);
  const total = bill + tip;
  const payOneMore = total % people;
  return {
    people,
    tip: tip / 100,
    total: total / 100,
    each: (total - payOneMore) / people / 100,
    payOneMore,
  };
}
