import { describe, expect, it } from "vite-plus/test";
import { homeGridBands, homeGridSpans } from "./homeGrid.js";
import type { HomeGridItem, HomeGridSpan } from "./homeGrid.js";

const card: HomeGridItem = { isChart: false, isWide: false };
const wideCard: HomeGridItem = { isChart: false, isWide: true };
const chart: HomeGridItem = { isChart: true, isWide: false };
const wideChart: HomeGridItem = { isChart: true, isWide: true };
const KINDS = [card, wideCard, chart, wideChart];

/** Every mix of this many items. */
const mixes = (length: number): Array<Array<HomeGridItem>> =>
  length === 0 ? [[]] : mixes(length - 1).flatMap((mix) => KINDS.map((kind) => [...mix, kind]));

/** The places left empty once a browser has put each item in the first room for it, in order. */
function holes(spans: ReadonlyArray<HomeGridSpan>, columns: number): number {
  const taken = new Set<string>();
  let [row, column] = [0, 0];
  for (const { columns: across, rows } of spans) {
    const cells = () =>
      Array.from({ length: across * rows }, (_, i) => [
        row + Math.floor(i / across),
        column + (i % across),
      ]);
    while (cells().some(([r, c = 0]) => c >= columns || taken.has(`${r}:${c}`))) {
      column += 1;
      if (column >= columns) {
        [row, column] = [row + 1, 0];
      }
    }
    for (const [r, c] of cells()) {
      taken.add(`${r}:${c}`);
    }
  }
  const last = Math.max(...[...taken].map((cell) => Number(cell.split(":")[0])));
  return (last + 1) * columns - taken.size;
}

describe("homeGridSpans", () => {
  it.each([
    [2, false],
    [2, true],
    [3, false],
  ] as const)("fills %i columns with no hole for every mix (narrow: %s)", (columns, isNarrow) => {
    for (const mix of [1, 2, 3, 4, 5].flatMap(mixes)) {
      const spans = columns === 2 ? homeGridSpans(mix, 2, isNarrow) : homeGridSpans(mix, 3);
      expect(spans).toHaveLength(mix.length);
      expect(holes(spans, columns)).toBe(0);
    }
  });

  it("puts two cards beside a chart twice their height", () => {
    expect(homeGridSpans([chart, card, card], 2)).toEqual([
      { columns: 1, rows: 2 },
      { columns: 1, rows: 1 },
      { columns: 1, rows: 1 },
    ]);
  });

  it("gives an odd last card the whole row", () => {
    expect(homeGridSpans([card, card, card], 2).at(-1)).toEqual({ columns: 2, rows: 1 });
  });

  it("gives a chart the whole of a narrow page, while cards still share a row", () => {
    expect(homeGridSpans([card, card, chart], 2, true)).toEqual([
      { columns: 1, rows: 1 },
      { columns: 1, rows: 1 },
      { columns: 2, rows: 1 },
    ]);
  });

  it("draws nothing for an empty page", () => {
    expect(homeGridSpans([], 3)).toEqual([]);
  });
});

describe("homeGridBands", () => {
  it("puts two cards beside a chart, in the order they are read", () => {
    expect(homeGridBands([card, card, chart, card, card])).toEqual([
      [[{ index: 0, rows: 1 }], [{ index: 1, rows: 1 }]],
      [
        [{ index: 2, rows: 2 }],
        [
          { index: 3, rows: 1 },
          { index: 4, rows: 1 },
        ],
      ],
    ]);
  });

  it("holds every item once, in columns that end together, whatever the mix", () => {
    for (const mix of [1, 2, 3, 4, 5].flatMap(mixes)) {
      const bands = homeGridBands(mix);
      const held = bands.flat().flatMap((column) => column.map(({ index }) => index));
      expect(held).toHaveLength(mix.length);
      expect(new Set(held)).toEqual(new Set(mix.keys()));
      for (const [left = [], right] of bands) {
        const tall = (column: typeof left) => column.reduce((sum, { rows }) => sum + rows, 0);
        expect(right ? tall(right) : tall(left)).toBe(tall(left));
      }
    }
  });
});
