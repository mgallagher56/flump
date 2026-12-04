// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { listWords, selectPayPage, selectPayRise } from "./pay-page.js";
import type { PayPage, PayPageState } from "./pay-page.js";
import type { StoredProfile } from "./picture/input.js";
import type { UkTaxYear } from "./types.js";

/**
 * By-hand values for the Take-home pay page (E12 S13). 2026/27, England, Wales and Northern
 * Ireland rates: Personal Allowance £12,570, basic rate 20% to £50,270 and 40% above, employee
 * Class 1 NI 8% from £12,570 to £50,270 and 2% above, Plan 2 9% above £29,385.
 */

const YEAR: UkTaxYear = "2026/27";

/** A year outside the supported list, as old stored data could name one. */
const UNSUPPORTED = "2019/20";
const isUkTaxYear = (year: string): year is UkTaxYear => year.length > 0;

const EMPLOYED: StoredProfile = {
  employmentType: "employed",
  pensionPercent: 5,
  isSalarySacrifice: false,
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
};

const page = (
  annualSalary: number | null | undefined,
  overrides: StoredProfile = {},
  taxYear: UkTaxYear = YEAR,
): PayPage => selectPayPage({ profile: { ...EMPLOYED, ...overrides }, annualSalary, taxYear });

const workedOut = (p: PayPage): Extract<PayPageState, { kind: "workedOut" }> => {
  if (p.state.kind !== "workedOut") {
    throw new Error(`expected workedOut, got ${p.state.kind}`);
  }
  return p.state;
};

describe("listWords", () => {
  it("joins none, one, two and three words", () => {
    expect(listWords([])).toBe("");
    expect(listWords(["a"])).toBe("a");
    expect(listWords(["a", "b"])).toBe("a and b");
    expect(listWords(["a", "b", "c"])).toBe("a, b and c");
  });
});

describe("selectPayPage: the state", () => {
  it.each([
    ["undefined", undefined],
    ["null", null],
    ["zero", 0],
    ["below zero", -100],
  ])("no saved salary (%s) asks for one, and the saved salary is 0", (_l, salary) => {
    const p = page(salary);
    expect(p.state).toEqual({ kind: "noSalary" });
    expect(p.savedSalary).toBe(0);
    expect(p.facts.annualSalary).toBeNull();
  });

  it("names the missing facts in order, with commas and 'and'", () => {
    const p = page(40_000, { employmentType: null, pensionPercent: null, isSalarySacrifice: null });
    expect(p.state).toEqual({
      kind: "missingFacts",
      missingWords: "employment type, pension contribution and pension method",
    });
    expect(p.savedSalary).toBe(40_000);
    expect(page(40_000, { pensionPercent: null, isSalarySacrifice: null }).state).toEqual({
      kind: "missingFacts",
      missingWords: "pension contribution and pension method",
    });
    // Salary sacrifice is a payroll arrangement: a self-employed person is not asked about it.
    expect(
      page(40_000, {
        employmentType: "self-employed",
        pensionPercent: null,
        isSalarySacrifice: null,
      }).state,
    ).toEqual({ kind: "missingFacts", missingWords: "pension contribution" });
  });

  it("refused with the engine's line when Scottish rates are not published", () => {
    const p = page(40_000, { taxRegion: "SCOTLAND" }, "2027/28");
    expect(p.state).toEqual({
      kind: "refused",
      notice:
        "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    });
  });

  it("refused with no line when the year is not supported", () => {
    if (!isUkTaxYear(UNSUPPORTED)) {
      throw new Error("unreachable");
    }
    expect(page(40_000, {}, UNSUPPORTED).state).toEqual({ kind: "refused", notice: null });
  });

  it("a typed take-home is the figure as entered, to the pound", () => {
    // 2,500.40 rounds to 2,500.
    expect(page(null, { monthlyTakeHome: 2500.4 }).state).toEqual({ kind: "typed", monthly: 2500 });
  });

  it("a saved salary wins over a typed take-home", () => {
    expect(page(32_000, { monthlyTakeHome: 2500 }).state.kind).toBe("workedOut");
  });
});

describe("selectPayPage: the worked-out page", () => {
  it("£32,000, 5% net-pay pension: tax and NI, then pension; the two detail figures", () => {
    // Pension 1,600; tax (30,400 - 12,570) x 20% = 3,566; NI (32,000 - 12,570) x 8% = 1,554.40.
    // Take-home 25,279.60 a year (25,280 rounded), 2,106.63 a month: £2,107. Tax 297.17 (297) + NI
    // 129.53 (130) = 427; pension 133.33: 133. Share not taken home (32,000 - 25,280) / 32,000 =
    // 6,720 / 32,000 = 0.21. Pay after pension 32,000 - 1,600 = 30,400.
    const s = workedOut(page(32_000));
    expect(s.takeHome.monthlyParts.takeHome).toBe(2107);
    expect(s.strip).toEqual({
      kind: "taxAndNiThenDeductions",
      taxAndNationalInsurance: 427,
      deductions: 133,
      thirdCard: "pension",
    });
    expect(s.shareNotTakenHome).toBeCloseTo(0.21, 10);
    expect(s.payAfterPension).toBe(30_400);
    expect(s.loanLeftOutNotice).toBeNull();
    expect(s.otherAssumptions).toEqual([]);
  });

  it("passes the take-home figure and its workings through unchanged", () => {
    const p = page(32_000);
    const s = workedOut(p);
    expect(p.takeHome.status === "known" && p.takeHome.value).toBe(s.takeHome);
  });

  it("no pension and no loan: Income Tax, then National Insurance", () => {
    // Tax (32,000 - 12,570) x 20% = 3,886, a month 323.83: 324. NI 1,554.40, a month 129.53: 130.
    const s = workedOut(page(32_000, { pensionPercent: 0 }));
    expect(s.strip).toEqual({
      kind: "incomeTaxThenNationalInsurance",
      incomeTax: 324,
      nationalInsurance: 130,
    });
    // Nothing goes to a pension: 32,000 - 0.
    expect(s.payAfterPension).toBe(32_000);
  });

  it("below the Personal Allowance with no pension: both parts are null, never 0", () => {
    // £10,000 is under £12,570, so no tax and no NI; nothing is taken off.
    const s = workedOut(page(10_000, { pensionPercent: 0 }));
    expect(s.strip).toEqual({
      kind: "incomeTaxThenNationalInsurance",
      incomeTax: null,
      nationalInsurance: null,
    });
    expect(s.shareNotTakenHome).toBe(0);
  });

  it("a loan and no pension: the third card is the student loan", () => {
    // Plan 2 (32,000 - 29,385) x 9% = 235.35, a month 19.61: 20. Take-home 26,324.25, a month
    // 2,193.69: 2,194, but 2,667 - 324 - 130 - 20 = 2,193, so tax gives a pound: 323 + 130 = 453.
    const s = workedOut(page(32_000, { pensionPercent: 0, studentLoanPlans: ["PLAN_2"] }));
    expect(s.strip).toEqual({
      kind: "taxAndNiThenDeductions",
      taxAndNationalInsurance: 453,
      deductions: 20,
      thirdCard: "studentLoan",
    });
  });

  it("a pension and a loan: the third card holds both", () => {
    // £42,000: pension 2,100 (175 a month); Plan 2 (42,000 - 29,385) x 9% = 1,135.35 (94.61, 95):
    // 175 + 95 = 270. Tax (39,900 - 12,570) x 20% = 5,466 (455.50) and NI 29,430 x 8% = 2,354.40
    // (196.20): 456 + 196. Take-home 30,944.25, a month 2,578.69: 2,579, but 3,500 - 456 - 196 -
    // 175 - 95 = 2,578, so tax gives a pound: 455 + 196 = 651.
    const s = workedOut(page(42_000, { studentLoanPlans: ["PLAN_2"] }));
    expect(s.strip).toEqual({
      kind: "taxAndNiThenDeductions",
      taxAndNationalInsurance: 651,
      deductions: 270,
      thirdCard: "pensionAndStudentLoan",
    });
  });

  it("a region not saved: the assumption is kept for the details", () => {
    const s = workedOut(page(32_000, { taxRegion: null }));
    expect(s.otherAssumptions).toEqual(["Assuming England, Wales and Northern Ireland rates."]);
    expect(s.loanLeftOutNotice).toBeNull();
  });

  it("a left-out loan is the hero's line, taken out of the other assumptions", () => {
    const line =
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.";
    const s = workedOut(page(40_000, { studentLoanPlans: ["PLAN_1"] }, "2027/28"));
    expect(s.loanLeftOutNotice).toBe(line);
    expect(s.otherAssumptions).toEqual([]);
  });

  it("pay after pension never goes below £0", () => {
    // A 100% contribution takes the whole salary: 12,000 - 12,000 = 0.
    expect(workedOut(page(12_000, { pensionPercent: 100 })).payAfterPension).toBe(0);
  });
});

describe("selectPayRise", () => {
  it("the default £5,000 on £32,000 adds £283 a month", () => {
    // £37,000: pension 1,850; tax (35,150 - 12,570) x 20% = 4,516; NI 24,430 x 8% = 1,954.40;
    // take-home 28,679.60, a month 2,389.97: 2,390. 2,390 - 2,107 = 283.
    expect(selectPayRise(page(32_000), 5000)).toBe(283);
  });

  it("£10,000 on £32,000 adds £566 a month", () => {
    // £42,000: pension 2,100; tax 5,466; NI 2,354.40; take-home 32,079.60, a month 2,673.30:
    // 2,673. 2,673 - 2,107 = 566.
    expect(selectPayRise(page(32_000), 10_000)).toBe(566);
  });

  it("£20,000 on £50,000 crosses the higher rate: £961 a month", () => {
    // £50,000: take-home 50,000 - 2,500 - 6,986 - 2,994.40 = 37,519.60, a month 3,126.63: 3,127.
    // £70,000: pension 3,500; tax 7,540 + (66,500 - 50,270) x 40% = 14,032; NI 3,016 + 19,730 x
    // 2% = 3,410.60; take-home 49,057.40, a month 4,088.12: 4,088. 4,088 - 3,127 = 961.
    expect(selectPayRise(page(50_000), 20_000)).toBe(961);
  });

  it("a rise of £0 or less adds nothing", () => {
    expect(selectPayRise(page(32_000), 0)).toBe(0);
    expect(selectPayRise(page(32_000), -500)).toBe(0);
  });

  it("adds nothing with no saved estimate to start from", () => {
    expect(selectPayRise(page(null), 5000)).toBe(0);
    expect(selectPayRise(page(40_000, { pensionPercent: null }), 5000)).toBe(0);
  });

  it("adds nothing on a typed take-home, which has no salary to raise", () => {
    expect(selectPayRise(page(null, { monthlyTakeHome: 2500 }), 5000)).toBe(0);
  });

  it("changes no saved figure", () => {
    const p = page(32_000);
    selectPayRise(p, 10_000);
    expect(p.savedSalary).toBe(32_000);
    expect(p.facts.annualSalary).toBe(32_000);
    expect(workedOut(p).takeHome.monthlyParts.takeHome).toBe(2107);
  });
});
