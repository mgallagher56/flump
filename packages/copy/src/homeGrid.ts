/*
 * How Home's cards and charts fill its grid. They keep the person's order, read across and then
 * down, and the grid has no hole: where they would leave one, some take more room than was asked.
 */

export interface HomeGridItem {
  isChart: boolean;
  /** The person asked for the full width: both columns of two, or two of three. */
  isWide: boolean;
}

export interface HomeGridSpan {
  columns: 1 | 2 | 3;
  /** In cards: a chart with anything beside it is as tall as two of them. */
  rows: 1 | 2;
}

/** The grid as it is filled: which columns are taken in the row being filled and in the next. */
interface Filled {
  row: number;
  next: number;
  cost: number;
  spans: Array<HomeGridSpan>;
}

/** A card twice as tall has the most empty space, so it is the last resort. */
const TALL_CARD_COST = 5;

interface Choice extends HomeGridSpan {
  cost: number;
}

/** The sizes an item may take, what was asked for first, and how far each is from it. */
function choices({ isChart, isWide }: HomeGridItem, columns: number, chartsFillRow: boolean) {
  const asked = isChart && chartsFillRow ? columns : isWide ? 2 : 1;
  const sizes: Array<Choice> = [];
  for (const across of ([1, 2, 3] as const).filter((n) => n >= asked && n <= columns)) {
    const cost = across - asked;
    sizes.push({ columns: across, rows: isChart && across < columns ? 2 : 1, cost });
    if (!isChart && across < columns) {
      sizes.push({ columns: across, rows: 2, cost: cost + TALL_CARD_COST });
    }
  }
  return sizes;
}

/** The grid with a size put in the first free place, or null when it does not fit there. */
function put(filled: Filled, { cost, ...span }: Choice, columns: number): Filled | null {
  let start = 0;
  while (filled.row & (1 << start)) {
    start += 1;
  }
  const taken = ((1 << span.columns) - 1) << start;
  const below = span.rows === 2 ? taken : 0;
  if (start + span.columns > columns || filled.row & taken || filled.next & below) {
    return null;
  }
  const full = (1 << columns) - 1;
  const row = filled.row | taken;
  const next = filled.next | below;
  return {
    row: row < full ? row : next % full,
    next: row < full ? next : 0,
    cost: filled.cost + cost,
    spans: [...filled.spans, span],
  };
}

/**
 * What each item spans in a grid of two or three columns, in the items' order: the sizes nearest
 * to those asked for that fill every row. On a narrow page (`chartsFillRow`) a chart takes the
 * whole row, while two cards still share one.
 */
export function homeGridSpans(
  items: ReadonlyArray<HomeGridItem>,
  columns: 2,
  chartsFillRow?: boolean,
): Array<HomeGridSpan & { columns: 1 | 2 }>;
export function homeGridSpans(items: ReadonlyArray<HomeGridItem>, columns: 3): Array<HomeGridSpan>;
export function homeGridSpans(
  items: ReadonlyArray<HomeGridItem>,
  columns: 2 | 3,
  chartsFillRow = false,
): Array<HomeGridSpan> {
  // The best way found to reach each state of the grid.
  let best = new Map([["0:0", { row: 0, next: 0, cost: 0, spans: [] } as Filled]]);
  for (const item of items) {
    const reached = new Map<string, Filled>();
    for (const filled of best.values()) {
      for (const choice of choices(item, columns, chartsFillRow)) {
        const after = put(filled, choice, columns);
        const state = after && `${after.row}:${after.next}`;
        if (after && state && after.cost < (reached.get(state)?.cost ?? Infinity)) {
          reached.set(state, after);
        }
      }
    }
    best = reached;
  }
  // Always there: every item on a row of its own fills the grid.
  return best.get("0:0")?.spans ?? [];
}

/** Items side by side: each column's, from the top. One column when an item fills the row. */
export type HomeGridBand = ReadonlyArray<ReadonlyArray<{ index: number; rows: 1 | 2 }>>;

/**
 * The same two-column grid as bands that each end on one line, for a page laid out in rows and
 * columns of boxes (the phone app on a tablet) and not by a grid.
 */
export function homeGridBands(items: ReadonlyArray<HomeGridItem>): Array<HomeGridBand> {
  const bands: Array<HomeGridBand> = [];
  let left: Array<{ index: number; rows: 1 | 2 }> = [];
  let right: typeof left = [];
  const tall = (column: typeof left) => column.reduce((sum, { rows }) => sum + rows, 0);
  homeGridSpans(items, 2).forEach(({ columns, rows }, index) => {
    if (columns === 2) {
      bands.push([[{ index, rows }]]);
      return;
    }
    (tall(left) <= tall(right) ? left : right).push({ index, rows });
    if (tall(left) === tall(right)) {
      bands.push([left, right]);
      left = [];
      right = [];
    }
  });
  return bands;
}
