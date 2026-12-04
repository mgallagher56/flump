// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { calculateRealRate, DEFAULT_RETIREMENT_INFLATION_RATE } from "./real-rate.js";

describe("calculateRealRate", () => {
  it("is (1 + nominal) / (1 + inflation) - 1, at 2% inflation unless given", () => {
    // 1.05 / 1.02 - 1 = 0.0294117...
    expect(calculateRealRate(0.05)).toBeCloseTo(0.02941176, 8);
    expect(DEFAULT_RETIREMENT_INFLATION_RATE).toBe(0.02);
  });

  it("refuses rates that are not finite, or inflation at or below -100%, saying which", () => {
    expect(() => calculateRealRate(Number.NaN)).toThrow(
      "Nominal and inflation rates must be finite numbers.",
    );
    expect(() => calculateRealRate(0.05, -1)).toThrow("Inflation rate must be greater than -100%.");
  });
});
