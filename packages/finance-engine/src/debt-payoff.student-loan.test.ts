import { describe, expect, it } from "vite-plus/test";
import { evaluateUkStudentLoan } from "./debt-payoff.js";
import { STUDENT_LOAN_INTEREST, studentLoanInterestPercent } from "./tax-rules.js";

// The repay-before-write-off estimate (debt-payoff.ts, evaluateUkStudentLoan): a balance B is repaid
// first when B <= R x (1 - (1 + r)^-N) / r, where R is the yearly repayment, r the plan's interest
// and N its write-off years. Ruled and worked by hand by fable-decider, 22 December 2026.
// Plan 2, 2026/27: threshold 29,385, rate 9% (GOV.UK "Repaying your student loan: what you pay",
// 2026/27 thresholds), written off after 30 years.
const outcome = (salary: number, balance: number, plan = "plan2") =>
  evaluateUkStudentLoan(plan, salary, balance, "2026/27").projectedOutcome;

describe("evaluateUkStudentLoan: repaid before write-off", () => {
  it("counts a balance the repayments clear inside the term as repaid", () => {
    // Salary 49,385: (49,385 - 29,385) x 9% = 1,800 a year, at 6% interest.
    // 20,000 x 6% = 1,200 of interest, so it falls by 600 in year one and clears in about 18.9 years.
    const r = evaluateUkStudentLoan("plan2", 49_385, 20_000, "2026/27");
    expect(r.annualRepayment).toBe(1800);
    expect(r.interestPercent).toBe(6);
    expect(r.willLikelyRepayBeforeWriteOff).toBe(true);
    expect(r.projectedOutcome).toBe("repaid_before_write_off");
  });

  it("turns on the balance 30 years of repayments clear", () => {
    // 1.06^-30 = 0.174110; 1,800 x (1 - 0.174110) / 0.06 = 24,776.70.
    expect(outcome(49_385, 24_776)).toBe("repaid_before_write_off");
    expect(outcome(49_385, 24_777)).toBe("written_off_first");
  });

  it("uses the interest Plan 2 charges at that salary", () => {
    // Salary 37,385: 8,000 x 9% = 720 a year; interest 4.1 + 3 x 8,000 / 23,500 = 5.1213%.
    // 720 x (1 - 1.051213^-30) / 0.051213 = 10,916.78.
    expect(evaluateUkStudentLoan("plan2", 37_385, 10_000, "2026/27").interestPercent).toBe(5.1);
    expect(outcome(37_385, 10_916)).toBe("repaid_before_write_off");
    expect(outcome(37_385, 10_917)).toBe("written_off_first");
  });

  it("is written off when repayments are nothing, or less than the interest", () => {
    // At the threshold the repayment is 0. At 49,385, 40,000 x 6% = 2,400 is more than 1,800.
    expect(outcome(29_385, 100)).toBe("written_off_first");
    expect(outcome(49_385, 40_000)).toBe("written_off_first");
  });
});

describe("studentLoanInterestPercent", () => {
  it("is the rate for the dates the calculators' words give", () => {
    // Changing these means changing `studentLoanAssumptions` in @flump/copy too.
    expect(STUDENT_LOAN_INTEREST).toMatchObject({
      validFrom: "2026-09-01",
      validTo: "2027-08-31",
    });
  });

  it.each([
    // GOV.UK "How interest is calculated - Plan 2": its own example incomes.
    ["plan2", 29_385, 4.1],
    ["plan2", 35_000, 4.82],
    ["plan2", 40_000, 5.46],
    ["plan2", 45_000, 6],
    ["plan2", 90_000, 6],
    ["plan2", 0, 4.1],
    ["plan1", 90_000, 4.1],
    ["plan4", 90_000, 4.1],
    ["plan5", 90_000, 4.1],
    ["postgrad", 20_000, 6],
  ] as const)("%s at %i is %f%%", (plan, salary, percent) => {
    expect(studentLoanInterestPercent(plan, salary)).toBeCloseTo(percent, 2);
  });
});
