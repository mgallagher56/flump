/**
 * The real rate, the inflation figure and the growth cases that the retirement plan, the Savings
 * page's "today's money" and the Pension page's pot estimate share (E33 RD6). In a file of their
 * own so those pages' narrow entries do not reach the retirement engine (E12 S12); `retirement.ts`
 * re-exports them.
 */

export const DEFAULT_RETIREMENT_INFLATION_RATE = 0.02;

/** Yearly growth before inflation, as decimals. */
export const DEFAULT_RETIREMENT_GROWTH_CASES = {
  lower: 0.02,
  middle: 0.05,
  higher: 0.08,
} as const;

/**
 * Converts a nominal annual rate and an annual inflation rate (both decimals, such as 0.05 and
 * 0.02) into the exact real annual rate: `(1 + nominalRate) / (1 + inflationRate) - 1`.
 */
export function calculateRealRate(
  nominalRate: number,
  inflationRate: number = DEFAULT_RETIREMENT_INFLATION_RATE,
): number {
  if (!Number.isFinite(nominalRate) || !Number.isFinite(inflationRate)) {
    throw new RangeError("Nominal and inflation rates must be finite numbers.");
  }
  if (1 + inflationRate <= 0) {
    throw new RangeError("Inflation rate must be greater than -100%.");
  }
  return (1 + nominalRate) / (1 + inflationRate) - 1;
}
