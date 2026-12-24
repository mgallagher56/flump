export interface ShareOfTotal {
  /** Whole percent, rounded to the nearest (halves up). */
  percent: number;
  /** "12%", "<1%" for a share under half a percent, ">99%" for one short of the whole. */
  label: string;
}

/**
 * One part of a total as a whole percent, halves up. A share above £0 that rounds to 0% reads
 * "<1%", never "0%"; one that rounds to 100% while other parts exist reads ">99%". Null when there
 * is nothing to show: an amount of £0 or less, or a total unknown or £0.
 */
export function shareOfTotal(part: number, total: number | null): ShareOfTotal | null {
  if (total === null || !(total > 0) || !(part > 0) || !Number.isFinite(part)) {
    return null;
  }
  // Multiplied before dividing, so an exact half (£1 of £200) is 0.5 and rounds up.
  const percent = Math.round((part * 100) / total);
  if (percent < 1) {
    return { percent, label: "<1%" };
  }
  if (percent >= 100 && part < total) {
    return { percent, label: ">99%" };
  }
  return { percent, label: `${percent}%` };
}

const SMALLEST_PART = 0.015;

/**
 * Where each part of a drawn whole ends, from 0 to 1, in the order given. A sliver is drawn wide
 * enough to see.
 */
export function drawnParts(amounts: ReadonlyArray<number>): Array<number> {
  const sum = amounts.reduce((s, amount) => s + amount, 0);
  const sizes = amounts.map((amount) => Math.max(SMALLEST_PART, amount / sum));
  const whole = sizes.reduce((s, size) => s + size, 0);
  let end = 0;
  return sizes.map((size, i) => {
    end = i === sizes.length - 1 ? 1 : end + size / whole;
    return end;
  });
}
