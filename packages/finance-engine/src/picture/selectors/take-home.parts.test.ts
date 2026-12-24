import { describe, expect, it } from "vite-plus/test";
import { monthlyPayParts } from "./take-home.js";

const base = {
  salary: 45_000,
  incomeTax: 6486,
  nationalInsurance: 2594,
  pension: 2250,
  studentLoan: 0,
};

describe("monthlyPayParts", () => {
  it("rounds each part to whole pounds and makes them add up to the monthly pay", () => {
    const parts = monthlyPayParts(base);
    expect(parts).toEqual({
      incomeTax: 541,
      nationalInsurance: 216,
      pension: 188,
      studentLoan: 0,
      takeHome: 2805,
    });
    const sum = Object.values(parts).reduce((a, b) => a + b, 0);
    expect(sum).toBe(Math.round(base.salary / 12));
  });

  it("given the monthly take-home, moves the pound of rounding to the largest deduction", () => {
    const annual = base.salary - base.incomeTax - base.nationalInsurance - base.pension; // 33,670
    const parts = monthlyPayParts({ ...base, takeHomeMonthly: Math.round(annual / 12) });
    expect(parts.takeHome).toBe(Math.round(annual / 12)); // 2,806, not the derived 2,805
    const sum = Object.values(parts).reduce((a, b) => a + b, 0);
    expect(sum).toBe(Math.round(base.salary / 12));
    // The pound of rounding comes off the largest deduction, Income Tax.
    expect(parts.incomeTax).toBe(540);
    expect(parts.nationalInsurance).toBe(216);
  });

  it("keeps the parts adding up across salaries when given the engine's take-home", () => {
    for (const salary of [18_000, 32_000, 58_000, 123_456]) {
      const f = {
        salary,
        incomeTax: salary * 0.17 + 0.4,
        nationalInsurance: salary * 0.06 + 0.3,
        pension: salary * 0.05,
        studentLoan: salary > 30_000 ? (salary - 28_470) * 0.09 : 0,
      };
      const takeHome = salary - f.incomeTax - f.nationalInsurance - f.pension - f.studentLoan;
      const parts = monthlyPayParts({ ...f, takeHomeMonthly: Math.round(takeHome / 12) });
      expect(parts.takeHome).toBe(Math.round(takeHome / 12));
      expect(Object.values(parts).reduce((a, b) => a + b, 0)).toBe(Math.round(salary / 12));
    }
  });
});
