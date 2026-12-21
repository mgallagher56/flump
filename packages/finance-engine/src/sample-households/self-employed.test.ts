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

describe("sampleSelfEmployedFigures with a salary (one person with both incomes)", () => {
  const SALARY = 35_000;

  it("counts the salary, so the profit is the same but no second Personal Allowance", () => {
    const figures = sampleSelfEmployedFigures(SALARY);
    expect(figures.payeSalary).toBe(35_000);
    // The records are unchanged: 30,000 - 4,000 = 26,000.
    expect(figures.profit).toBe(26_000);
  });

  it("taxes the profit on top of the salary in the 2026/27 bands", () => {
    const figures = sampleSelfEmployedFigures(SALARY);
    // Salary uses the 12,570 allowance and 35,000 - 12,570 = 22,430 of the 37,700 basic band.
    // Basic band left: 37,700 - 22,430 = 15,270.
    // 15,270 x 20% + (26,000 - 15,270) x 40% = 3,054 + 10,730 x 40% = 3,054 + 4,292 = 7,346.
    expect(figures.incomeTax).toBeCloseTo(7346, 2);
  });

  it("caps Class 4 at the annual maximum for Class 1 and Class 4 together", () => {
    const figures = sampleSelfEmployedFigures(SALARY);
    // Class 1 at 8%: 22,430 x 8% = 1,794.40. 37,700 x 6% = 2,262; 2,262 - 1,794.40 = 467.60.
    // 467.60 / 6% = 7,793.33 of profit at 6%; 13,430 - 7,793.33 = 5,636.67 at 2% = 112.73.
    // 467.60 + 112.73 = 580.33 (below 805.80 with no salary).
    expect(figures.nationalInsurance).toBeCloseTo(580.33, 2);
  });

  it("bills the tax not paid through PAYE: Income Tax on the profit and Class 4", () => {
    // 7,346 + 580.33 = 7,926.33.
    expect(sampleSelfEmployedFigures(SALARY).taxBill).toBeCloseTo(7926.33, 2);
  });
});
