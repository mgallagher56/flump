// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { monthlyMortgagePayment } from "./mortgage-page.js";

describe("monthlyMortgagePayment", () => {
  it("returns 0 for any missing input rather than NaN or Infinity", () => {
    for (const args of [
      [0, 4, 25],
      [200_000, 0, 25],
      [200_000, 4, 0],
      [200_000, 0, 0],
    ] as const) {
      const v = monthlyMortgagePayment(args[0], args[1], args[2], "repayment");
      expect(Number.isFinite(v)).toBe(true);
      expect(v).toBe(0);
    }
  });

  it("computes a repayment and an interest-only payment", () => {
    expect(monthlyMortgagePayment(200_000, 4, 25, "repayment")).toBeCloseTo(1055.67, 1);
    expect(monthlyMortgagePayment(200_000, 4, 25, "interest-only")).toBeCloseTo(666.67, 1);
  });
});
