/** A row as laid out, from the top of the list. */
export interface ListedRow {
  key: string;
  y: number;
  height: number;
}

/**
 * The place a dragged row would take, from 0: past every other row whose middle its own middle has
 * passed. `rows` are in the order drawn, and `dy` is how far the row has been carried.
 */
export function dragPlace(rows: ReadonlyArray<ListedRow>, key: string, dy: number): number {
  const held = rows.find((row) => row.key === key);
  if (!held) {
    return 0;
  }
  const from = rows.indexOf(held);
  const top = held.y + dy;
  const bottom = top + held.height;
  const middle = ({ y, height }: ListedRow) => y + height / 2;
  // The edge that leads: a tall row swaps as soon as it is over the next one's middle.
  const before = rows.slice(0, from).filter((row) => middle(row) < top).length;
  const after = rows.slice(from + 1).filter((row) => middle(row) < bottom).length;
  return before + after;
}
