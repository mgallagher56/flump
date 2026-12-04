import { formatEstimate as formatEstimateWith, roundEstimate } from "@flump/finance-engine";
import { formatMoney } from "@repo/ui";

/**
 * Round a long-range estimate to three significant figures (E16 P8). The rule lives in the engine
 * (`roundEstimate`), which the mobile app reads too (E12 S11); re-exported here for web's callers.
 */
export { roundEstimate };

/** Whole pounds as web writes them ("£206,000"), the formatter the engine's estimate sentences take. */
export const wholePoundsText = (value: number): string =>
  formatMoney(value, { fractionDigits: 0 }).text;

/**
 * "~£206,000": a rounded estimate in en-GB pounds (Rule B9: "~" for long-range projections, not
 * "About"). The rule is the engine's `formatEstimate` (E12 S21), with web's pounds.
 */
export const formatEstimate = (value: number): string => formatEstimateWith(value, wholePoundsText);
