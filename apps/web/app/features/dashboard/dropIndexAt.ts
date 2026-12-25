export interface PlacedItem {
  key: string;
  left: number;
  top: number;
  width: number;
  height: number;
}

/**
 * The place, among items in the order drawn, that a pointer at this point in the grid asks for, or
 * null between two of them. Above the grid is the first place and below it the last.
 */
export function dropIndexAt(
  items: ReadonlyArray<PlacedItem>,
  { x, y }: { x: number; y: number },
): number | null {
  if (items.length === 0) {
    return null;
  }
  if (y < 0) {
    return 0;
  }
  if (y > Math.max(...items.map(({ top, height }) => top + height))) {
    return items.length - 1;
  }
  const over = items.findIndex(
    ({ left, top, width, height }) =>
      x >= left && x <= left + width && y >= top && y <= top + height,
  );
  return over < 0 ? null : over;
}
