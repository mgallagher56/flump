import { describe, expect, it } from "vite-plus/test";
import {
  STUDENT_LOAN_PENSION_EXAMPLE,
  studentLoanPensionTool,
} from "./calculator-tools-student-loan-pension.js";
import type { StudentLoanPensionInput } from "./calculator-tools-student-loan-pension.js";

const NOW = new Date("2026-12-22T12:00:00Z");

const stateOf = (change: Partial<StudentLoanPensionInput> = {}, now = NOW) =>
  studentLoanPensionTool({ ...STUDENT_LOAN_PENSION_EXAMPLE, ...change }, now).state;

const exampleOn = (day: string) =>
  studentLoanPensionTool(STUDENT_LOAN_PENSION_EXAMPLE, new Date(day));

const estimateOf = (change: Partial<StudentLoanPensionInput> = {}) => {
  const state = stateOf(change);
  if (state.kind !== "estimate") {
    throw new Error(`expected an estimate, got ${state.kind}`);
  }
  return state;
};

describe("studentLoanPensionTool, 2026/27", () => {
  it("compares the example: Plan 2, £38,000, £45,000 owed, £100 a month", () => {
    const { loan, pension, threshold, ratePercent, writeOffYears } = estimateOf();
    // Repaid from pay: (38,000 - 29,385) x 9% = 775.35. Left: 45,000 - 775.35 - 1,200.
    expect(loan).toEqual({
      lessTakeHome: 1200,
      extraToLoan: 1200,
      repaidFromPay: 775.35,
      postgradRepaidFromPay: null,
      intoPension: 0,
      loanLeft: 43_024.65,
    });
    // £1 given up costs 1 - 0.20 - 0.08 - 0.09 = 63p: 1,200 / 0.63 = 1,904.76.
    // Repaid: (38,000 - 1,904.76 - 29,385) x 9% = 603.92. Left: 45,000 - 603.92.
    expect(pension.lessTakeHome).toBeCloseTo(1200, 1);
    expect(pension.intoPension).toBeCloseTo(1904.76, 1);
    expect(pension.repaidFromPay).toBeCloseTo(603.92, 1);
    expect(pension.loanLeft).toBeCloseTo(44_396.08, 1);
    expect(pension.extraToLoan).toBe(0);
    expect([threshold, ratePercent, writeOffYears]).toEqual([29_385, 9, 30]);
  });

  it("counts a postgraduate loan repaid as well", () => {
    // 1 - 0.20 - 0.08 - 0.09 - 0.06 = 57p: 1,200 / 0.57 = 2,105.26.
    // Postgraduate: (38,000 - 21,000) x 6% = 1,020; less 2,105.26 x 6% = 893.68.
    const { loan, pension, postgrad } = estimateOf({ alsoPostgrad: true });
    expect(pension.intoPension).toBeCloseTo(2105.26, 1);
    expect(loan.postgradRepaidFromPay).toBe(1020);
    expect(postgrad).toEqual({ threshold: 21_000, ratePercent: 6 });
    expect(pension.postgradRepaidFromPay).toBeCloseTo(893.68, 1);
    // The balance is this plan's alone, so the postgraduate repayment is not taken off it.
    expect(loan.loanLeft).toBe(43_024.65);
  });

  it("takes a postgraduate loan once when it is the plan", () => {
    // 1 - 0.20 - 0.08 - 0.06 = 66p: 1,200 / 0.66 = 1,818.18.
    const { loan, pension } = estimateOf({ plan: "postgrad", alsoPostgrad: true });
    expect(pension.intoPension).toBeCloseTo(1818.18, 1);
    expect(loan.repaidFromPay).toBe(1020);
    expect(loan.postgradRepaidFromPay).toBeNull();
  });

  it("follows pay across the higher rate line", () => {
    // 51,000: the 730 above 50,270 costs 1 - 0.40 - 0.02 - 0.09 = 49p each, 357.70.
    // The other 842.30 costs 63p each: 1,336.98. In all 2,066.98.
    expect(estimateOf({ salary: 51_000 }).pension.intoPension).toBeCloseTo(2066.98, 1);
  });

  it("follows pay across the loan's threshold", () => {
    // 30,000: the 615 above 29,385 costs 63p each, 387.45. The other 812.55 costs 72p: 1,128.54.
    const { loan, pension } = estimateOf({ salary: 30_000 });
    expect(pension.intoPension).toBeCloseTo(1743.54, 1);
    expect(loan.repaidFromPay).toBe(55.35);
    expect(pension.repaidFromPay).toBe(0);
  });

  it("follows Scottish bands, and Plan 4's threshold", () => {
    // 44,000: the 338 above 43,662 costs 1 - 0.42 - 0.08 - 0.09 = 41p each, 138.58.
    // The other 1,061.42 is at 21%: 1 - 0.21 - 0.08 - 0.09 = 62p, 1,711.97. In all 2,049.97.
    const { loan, pension } = estimateOf({ plan: "plan4", salary: 44_000, region: "SCOTLAND" });
    expect(pension.intoPension).toBeCloseTo(2049.97, 1);
    // (44,000 - 33,795) x 9% = 918.45.
    expect(loan.repaidFromPay).toBe(918.45);
  });

  it("gives no figures when nothing is owed or the year would clear the loan", () => {
    expect(stateOf({ balance: 0 }).kind).toBe("nothingOwed");
    // 775.35 + 1,200 = 1,975.35 is the year's payment.
    expect(stateOf({ balance: 1975.34 }).kind).toBe("clearedWithinYear");
    expect(estimateOf({ balance: 1975.35 }).loan.loanLeft).toBe(0);
  });

  it("gives no figures when pay cannot cover the amount", () => {
    expect(stateOf({ salary: 1000 }).kind).toBe("payTooLow");
  });

  it("never carries rates forward to a year without them", () => {
    const now = new Date("2027-05-01T12:00:00Z");
    expect(stateOf({ region: "SCOTLAND" }, now).kind).toBe("notice");
    expect(stateOf({ plan: "plan1" }, now).kind).toBe("notice");
  });

  it("says no repayments were due, for a plan nobody repaid that year", () => {
    // Plan 5 repayments start in 2026/27.
    expect(stateOf({ plan: "plan5" }, new Date("2025-06-01T12:00:00Z"))).toEqual({
      kind: "notice",
      notice: "No Plan 5 repayments were due in the 2025 to 2026 tax year.",
    });
  });

  it("shows the rates banner and marks the estimate for a provisional or missing year only", () => {
    expect(exampleOn("2026-12-22")).toMatchObject({
      banner: { show: false, isFallback: false, calendarYear: "2026/27" },
      state: { kind: "estimate", unverified: false },
    });
    expect(exampleOn("2027-05-01")).toMatchObject({
      banner: { show: true, isFallback: false, kind: "provisional", calendarYear: "2027/28" },
      state: { kind: "estimate", unverified: true },
    });
    expect(exampleOn("2028-05-01")).toMatchObject({
      year: "2027/28",
      banner: { show: true, isFallback: true, calendarYear: "2028/29" },
    });
  });

  it("asks for a blank figure, never reading it as £0", () => {
    for (const blank of [{ salary: null }, { balance: null }, { monthly: null }]) {
      expect(stateOf(blank).kind).toBe("needsFigures");
    }
  });

  it("stops at midnight UK time on 6 April 2029, when the limit on salary sacrifice starts", () => {
    expect(stateOf({}, new Date("2029-04-05T22:59:00Z")).kind).toBe("estimate");
    expect(stateOf({}, new Date("2029-04-05T23:00:00Z")).kind).toBe("rulesChanged");
  });

  it("stays within 50p of the same drop where the Personal Allowance falls in whole pounds", () => {
    for (let salary = 100_000; salary <= 126_000; salary += 500) {
      const { loan, pension } = estimateOf({ salary, balance: 90_000, monthly: 70 });
      expect(Math.abs(pension.lessTakeHome - loan.lessTakeHome), String(salary)).toBeLessThan(0.5);
    }
  });
});
