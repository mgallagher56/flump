/** Where a block sits, as fractions of the plot from its top left corner. */
export interface BlockPlace {
  x: number;
  y: number;
  width: number;
  height: number;
}

/** A Home chart's plot is about this many times as wide as it is tall. */
const PLOT_SHAPE = 2;

/** The longest side over the shortest of the least square block in a strip. */
function worstShape(row: ReadonlyArray<number>, side: number): number {
  const area = row.reduce((sum, size) => sum + size, 0);
  return Math.max(
    ...row.map((size) =>
      Math.max((side * side * size) / (area * area), (area * area) / (side * side * size)),
    ),
  );
}

/**
 * Places blocks so that each one's area is its share of the total, keeping them as near square as
 * they go (the squarified treemap of Bruls, Huizing and van Wijk, 2000). Amounts are above 0. The
 * places come back in the order given; the largest block is always at the top left.
 */
export function squareBlocks(amounts: ReadonlyArray<number>): Array<BlockPlace> {
  const total = amounts.reduce((sum, amount) => sum + amount, 0);
  const order = amounts
    .map((amount, index) => ({ index, size: (amount / total) * PLOT_SHAPE }))
    .sort((a, b) => b.size - a.size || a.index - b.index);
  const places: Array<BlockPlace> = [];
  let left = 0;
  let top = 0;
  let next = 0;
  while (next < order.length) {
    const width = PLOT_SHAPE - left;
    const height = 1 - top;
    const side = Math.min(width, height);
    const row = [order[next]?.size ?? 0];
    for (let i = next + 1; i < order.length; i++) {
      const wider = [...row, order[i]?.size ?? 0];
      if (worstShape(wider, side) > worstShape(row, side)) {
        break;
      }
      row.push(order[i]?.size ?? 0);
    }
    const area = row.reduce((sum, size) => sum + size, 0);
    const depth = area / side;
    const upright = width >= height;
    let along = 0;
    for (const [i, size] of row.entries()) {
      const length = size / depth;
      const index = order[next + i]?.index ?? 0;
      places[index] = {
        x: (upright ? left : left + along) / PLOT_SHAPE,
        y: upright ? top + along : top,
        width: (upright ? depth : length) / PLOT_SHAPE,
        height: upright ? length : depth,
      };
      along += length;
    }
    if (upright) {
      left += depth;
    } else {
      top += depth;
    }
    next += row.length;
  }
  return places;
}
