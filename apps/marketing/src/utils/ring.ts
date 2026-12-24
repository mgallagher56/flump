/** A ring drawn as one dashed circle a part, on a 100 by 100 box and starting at the top. */
export interface RingPart {
  /** Unique in the ring. */
  id: string;
  amount: number;
}

/** The gap between two parts, in the box's own units. */
const GAP = 1.5;

/** Where each part's stretch of a circle of radius `r` starts and how long it is, in order. */
export function ringStretches<T extends RingPart>(parts: ReadonlyArray<T>, r: number) {
  const around = 2 * Math.PI * r;
  const total = parts.reduce((sum, { amount }) => sum + amount, 0);
  const along = (amount: number) => (total > 0 ? (amount / total) * around : 0);
  return parts.map((part, index) => {
    const before = parts.slice(0, index).reduce((sum, { amount }) => sum + amount, 0);
    return {
      ...part,
      dash: `${Math.max(0, along(part.amount) - GAP).toFixed(2)} ${around.toFixed(2)}`,
      offset: (-along(before)).toFixed(2),
    };
  });
}
