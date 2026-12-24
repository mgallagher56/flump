/**
 * The scale of one small line panel, for charts that draw each group of accounts on its own (what
 * you own and what you owe by month). Each panel has its own scale, so a group a hundredth of the
 * size of another can still be read. Web and phone draw from this, so a panel has one shape.
 */

/** A panel spans at least this share of its largest amount, so a small move is not a cliff. */
const MIN_SPAN_SHARE = 0.05;

export interface PanelRange {
  low: number;
  high: number;
}

/** The lowest and highest value a panel holds, its own values centred when they barely move. */
export function selectPanelRange(
  values: ReadonlyArray<number>,
  minSpanShare = MIN_SPAN_SHARE,
): PanelRange {
  const low = values.length > 0 ? Math.min(...values) : 0;
  const high = values.length > 0 ? Math.max(...values) : 0;
  const least = Math.max(Math.abs(low), Math.abs(high)) * minSpanShare || 1;
  if (high - low >= least) {
    return { low, high };
  }
  const middle = (low + high) / 2;
  return { low: middle - least / 2, high: middle + least / 2 };
}

/** Each value's height in its panel: 0 is the bottom, 1 the top. */
export function selectPanelFractions(values: ReadonlyArray<number>): Array<number> {
  const { low, high } = selectPanelRange(values);
  return values.map((v) => (v - low) / (high - low));
}
