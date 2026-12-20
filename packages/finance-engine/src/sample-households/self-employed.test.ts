import { describe, expect, it } from "vite-plus/test";
import { sampleSelfEmployedFigures } from "./self-employed.js";

describe("sampleSelfEmployedFigures", () => {
  it("is for the tax year holding the samples' now, 15 November 2026", () => {
    // 6 April 2026 to 5 April 2027.
    expect(sampleSelfEmployedFigures().taxYear).toBe("2026/27");
  });

  it("deducts the allowable costs, being more than the trading allowance", () => {
    const figures = sampleSelfEmployedFigures();
    expect(figures.income).toBe(30_000);
    expect(figures.allowableCosts).toBe(4000);
    // 30,000 - 4,000 = 26,000 (4,000 is more than the 1,000 trading allowance).
    expect(figures.profit).toBe(26_000);
  });

  it("estimates Income Tax, Class 4 and the bill by the 2026/27 rules", () => {
    const figures = sampleSelfEmployedFigures();
    // (26,000 - 12,570) x 20% = 13,430 x 20% = 2,686.
    expect(figures.incomeTax).toBeCloseTo(2686, 2);
    // 13,430 x 6% = 805.80.
    expect(figures.nationalInsurance).toBeCloseTo(805.8, 2);
    // 2,686 + 805.80 = 3,491.80.
    expect(figures.taxBill).toBeCloseTo(3491.8, 2);
  });
});
