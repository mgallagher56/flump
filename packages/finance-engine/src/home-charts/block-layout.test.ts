import { describe, expect, it } from "vite-plus/test";
import { squareBlocks } from "./block-layout.js";

describe("squareBlocks", () => {
  it("fills the plot with one block", () => {
    expect(squareBlocks([5])).toEqual([{ x: 0, y: 0, width: 1, height: 1 }]);
  });

  it("puts two equal blocks side by side in a plot twice as wide as it is tall", () => {
    expect(squareBlocks([3, 3])).toEqual([
      { x: 0, y: 0, width: 0.5, height: 1 },
      { x: 0.5, y: 0, width: 0.5, height: 1 },
    ]);
  });

  it("gives places in the order asked, largest at the top left", () => {
    const [small, large] = squareBlocks([1, 3]);
    expect(large).toEqual({ x: 0, y: 0, width: 0.75, height: 1 });
    expect(small).toEqual({ x: 0.75, y: 0, width: 0.25, height: 1 });
  });

  it.each([[[6, 6, 4, 3, 2, 2, 1]], [[1000, 1, 1]], [[5, 4, 3, 2, 1, 1, 1, 1]]])(
    "covers the whole plot with no overlap: %j",
    (amounts) => {
      const total = amounts.reduce((sum, amount) => sum + amount, 0);
      const places = squareBlocks(amounts);
      for (const [i, a] of places.entries()) {
        expect(a.width * a.height).toBeCloseTo((amounts[i] ?? 0) / total, 9);
        expect(a.x + a.width).toBeLessThanOrEqual(1 + 1e-9);
        expect(a.y + a.height).toBeLessThanOrEqual(1 + 1e-9);
        for (const b of places.slice(i + 1)) {
          const across = Math.min(a.x + a.width, b.x + b.width) - Math.max(a.x, b.x);
          const down = Math.min(a.y + a.height, b.y + b.height) - Math.max(a.y, b.y);
          expect(Math.min(across, down)).toBeLessThan(1e-9);
        }
      }
    },
  );

  it("has nothing to place with no amounts", () => {
    expect(squareBlocks([])).toEqual([]);
  });
});
