import { describe, expect, it } from "vite-plus/test";
import { selectPanelFractions, selectPanelRange } from "./chart-panels.js";

describe("selectPanelRange", () => {
  it("fits a panel to its own values when they move by 5% or more", () => {
    expect(selectPanelRange([1000, 1200, 1100])).toEqual({ low: 1000, high: 1200 });
    // 950 to 1,000 is exactly 5% of 1,000.
    expect(selectPanelRange([950, 1000])).toEqual({ low: 950, high: 1000 });
  });

  it("spans 5% of the largest amount, centred, when they move by less", () => {
    // 5% of 200,000 is 10,000, round the middle of 199,000 and 200,000: 199,500 +/- 5,000.
    expect(selectPanelRange([199_000, 200_000])).toEqual({ low: 194_500, high: 204_500 });
    // Below zero the size counts, not the sign: 5% of 200 is 10, round -200.
    expect(selectPanelRange([-200, -200])).toEqual({ low: -205, high: -195 });
  });

  it("takes a larger least span", () => {
    // A quarter of 200,000 is 50,000, round the middle of 199,000 and 200,000: 199,500 +/- 25,000.
    expect(selectPanelRange([199_000, 200_000], 0.25)).toEqual({ low: 174_500, high: 224_500 });
  });

  it("still has a height at £0, or with no months", () => {
    expect(selectPanelRange([0, 0])).toEqual({ low: -0.5, high: 0.5 });
    expect(selectPanelRange([])).toEqual({ low: -0.5, high: 0.5 });
  });
});

describe("selectPanelFractions", () => {
  it("places each value between the bottom and the top", () => {
    expect(selectPanelFractions([1000, 1200, 1100])).toEqual([0, 1, 0.5]);
  });

  it("draws a level line through the middle for a balance that does not move", () => {
    expect(selectPanelFractions([500, 500])).toEqual([0.5, 0.5]);
  });
});
