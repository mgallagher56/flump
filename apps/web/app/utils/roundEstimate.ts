import { roundEstimate } from "@flump/finance-engine";
import { formatMoney } from "@repo/ui";

/**
 * Round a long-range estimate to three significant figures (E16 P8). The rule lives in the engine
 * (`roundEstimate`), which the mobile app reads too (E12 S11); re-exported here for web's callers.
 */
export { roundEstimate };

/** "~£206,000": a rounded estimate in en-GB pounds (Rule B9: "~" for long-range projections, not "About"). */
export const formatEstimate = (value: number): string =>
  `~${formatMoney(roundEstimate(value), { fractionDigits: 0 }).text}`;
