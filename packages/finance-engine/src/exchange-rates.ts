/** A rate is kept to this many decimal places, as the contract and the forms take it. */
const RATE_PLACES = 1e6;
/** Below this, six decimal places could put a cost out by more than 0.05%. */
const SMALLEST_RATE = 0.001;

/**
 * How much of `to` one unit of `from` buys, from a day's rates against one shared currency.
 * Null when either is missing, or the figure is too small to hold in six decimal places.
 */
export function crossRate(
  rates: Readonly<Record<string, number>>,
  from: string,
  to: string,
): number | null {
  const rate = Math.round(((rates[to] ?? Number.NaN) / (rates[from] ?? Number.NaN)) * RATE_PLACES);
  return rate >= SMALLEST_RATE * RATE_PLACES && Number.isFinite(rate) ? rate / RATE_PLACES : null;
}
