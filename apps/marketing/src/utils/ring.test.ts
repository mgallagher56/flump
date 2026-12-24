import { describe, expect, it } from "vite-plus/test";
import { ringStretches } from "./ring";

describe("ringStretches", () => {
  it("starts each part where the one before it ends, a gap short of the next", () => {
    // Radius 50 / pi: 100 all the way round, so amounts out of 200 are halves of themselves.
    const parts = [
      { id: "a", amount: 100 },
      { id: "b", amount: 60 },
      { id: "c", amount: 40 },
    ];
    expect(
      ringStretches(parts, 50 / Math.PI).map(({ id, dash, offset }) => [id, dash, offset]),
    ).toEqual([
      ["a", "48.50 100.00", "0.00"],
      ["b", "28.50 100.00", "-50.00"],
      ["c", "18.50 100.00", "-80.00"],
    ]);
  });

  it("draws nothing for amounts that come to nothing", () => {
    expect(ringStretches([{ id: "a", amount: 0 }], 50 / Math.PI)[0]?.dash).toBe("0.00 100.00");
  });
});
