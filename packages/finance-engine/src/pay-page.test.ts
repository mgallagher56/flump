// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { listWords, payChangeMin, selectPayChange, selectPayPage } from "./pay-page.js";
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

describe("payChangeMin", () => {
  it("is £50,000 less, or the largest whole £500 step that leaves some pay", () => {
    expect(payChangeMin(80_000)).toBe(-50_000);
    expect(payChangeMin(50_501)).toBe(-50_000);
    expect(payChangeMin(50_500)).toBe(-50_000);
    // 50,499 rounds up to 50,500, less a step: 50,000.
    expect(payChangeMin(50_499)).toBe(-50_000);
    expect(payChangeMin(50_000)).toBe(-49_500);
    // 32,123 rounds up to 32,500, less a step: 32,000, which leaves £123 of pay.
    expect(payChangeMin(32_123)).toBe(-32_000);
    expect(payChangeMin(32_000)).toBe(-31_500);
    expect(payChangeMin(501)).toBe(-500);
    expect(payChangeMin(500)).toBe(-0);
    expect(payChangeMin(0)).toBe(-0);
  });
});

describe("selectPayChange", () => {
  // £32,000, 5% net pay pension: pension 1,600; tax (30,400 - 12,570) x 20% = 3,566; NI 19,430 x
  // 8% = 1,554.40. A month: tax 297.17 (297), NI 129.53 (130), pension 133.33 (133), pay 2,666.67
  // (2,667), take-home 2,667 - 297 - 130 - 133 = 2,107.

  it("the default £5,000 rise on £32,000 adds £283 a month, and says where the rest goes", () => {
    // £37,000: pension 1,850 (154.17: 154); tax (35,150 - 12,570) x 20% = 4,516 (376.33: 376);
    // NI 24,430 x 8% = 1,954.40 (162.87: 163); pay 3,083.33 (3,083); take-home 3,083 - 376 - 163
    // - 154 = 2,390. Change: take-home 283, tax 79, NI 33, pension 21: 416 = 3,083 - 2,667.
    expect(selectPayChange(page(32_000), 5000)).toEqual({
      held: 5000,
      monthly: 283,
      payBeforeTax: 416,
      parts: { incomeTax: 79, nationalInsurance: 33, pension: 21, studentLoan: 0, takeHome: 283 },
    });
  });

  it("£10,000 on £32,000 adds £566 a month", () => {
    // £42,000: pension 2,100; tax 5,466; NI 2,354.40; take-home 32,079.60, a month 2,673.30:
    // 2,673. 2,673 - 2,107 = 566.
    expect(selectPayChange(page(32_000), 10_000)?.monthly).toBe(566);
  });

  it("£20,000 on £50,000 crosses the higher rate: £961 a month", () => {
    // £50,000: take-home 50,000 - 2,500 - 6,986 - 2,994.40 = 37,519.60, a month 3,126.63: 3,127.
    // £70,000: pension 3,500; tax 7,540 + (66,500 - 50,270) x 40% = 14,032; NI 3,016 + 19,730 x
    // 2% = 3,410.60; take-home 49,057.40, a month 4,088.12: 4,088. 4,088 - 3,127 = 961.
    expect(selectPayChange(page(50_000), 20_000)?.monthly).toBe(961);
  });

  it("£50,000 on £50,000 is the most a rise can be: £2,336 a month", () => {
    // £100,000: pension 5,000; taxable 95,000 - 12,570 = 82,430: 37,700 x 20% = 7,540 plus 44,730
    // x 40% = 17,892, tax 25,432; NI 3,016 + 49,730 x 2% = 4,010.60; take-home 65,557.40, a month
    // 5,463.12: 5,463. 5,463 - 3,127 = 2,336.
    expect(selectPayChange(page(50_000), 50_000)?.monthly).toBe(2336);
    // A larger change is held at £50,000, and says so.
    expect(selectPayChange(page(50_000), 50_500)).toMatchObject({ held: 50_000, monthly: 2336 });
  });

  it("a £5,000 fall on £32,000 takes £284 a month off, with every part falling", () => {
    // £27,000: pension 1,350 (112.50: 113); tax (25,650 - 12,570) x 20% = 2,616 (218); NI 14,430
    // x 8% = 1,154.40 (96.20: 96); pay 2,250; take-home 2,250 - 218 - 96 - 113 = 1,823 (yearly
    // 21,879.60, a month 1,823.30). Change: take-home -284, tax -79, NI -34, pension -20: -417 =
    // 2,250 - 2,667.
    expect(selectPayChange(page(32_000), -5000)).toEqual({
      held: -5000,
      monthly: -284,
      payBeforeTax: -417,
      parts: {
        incomeTax: -79,
        nationalInsurance: -34,
        pension: -20,
        studentLoan: 0,
        takeHome: -284,
      },
    });
  });

  it("a student loan's part moves with the pay: a £5,000 rise on £32,000 with Plan 2", () => {
    // Plan 2, 9% above £29,385. £32,000: loan 2,615 x 9% = 235.35 (19.61: 20); take-home
    // 32,000 - 1,600 - 3,566 - 1,554.40 - 235.35 = 25,044.25, a month 2,087.02: 2,087. £37,000:
    // loan 7,615 x 9% = 685.35 (57.11: 57); take-home 37,000 - 1,850 - 4,516 - 1,954.40 - 685.35
    // = 27,994.25, a month 2,332.85: 2,333. Change: loan 37, take-home 246, tax 79, NI 33,
    // pension 21: 416.
    expect(selectPayChange(page(32_000, { studentLoanPlans: ["PLAN_2"] }), 5000)).toEqual({
      held: 5000,
      monthly: 246,
      payBeforeTax: 416,
      parts: { incomeTax: 79, nationalInsurance: 33, pension: 21, studentLoan: 37, takeHome: 246 },
    });
  });

  it("a rise across the £100,000 taper: £50,000 on £80,000 adds £1,900 a month", () => {
    // £80,000: pension 4,000; taxable 76,000 - 12,570 = 63,430: 7,540 + 25,730 x 40% = 10,292,
    // tax 17,832; NI 3,016 + 29,730 x 2% = 3,610.60; take-home 54,557.40, a month 4,546.45: 4,546.
    // £130,000: pension 6,500; adjusted net income 123,500 takes (123,500 - 100,000) / 2 = 11,750
    // off the allowance, leaving 820; taxable 122,680: 7,540 + 84,980 x 40% = 33,992, tax 41,532;
    // NI 3,016 + 79,730 x 2% = 4,610.60; take-home 77,357.40, a month 6,446.45: 6,446.
    // 6,446 - 4,546 = 1,900.
    expect(selectPayChange(page(80_000), 50_000)?.monthly).toBe(1900);
  });

  it("is null in a year with no published rates for the saved region", () => {
    expect(selectPayChange(page(40_000, { taxRegion: "SCOTLAND" }, "2027/28"), 5000)).toBeNull();
  });

  it("a fall of £500 is a change too (the edge just below £0)", () => {
    // £31,500: pension 1,575; tax (29,925 - 12,570) x 20% = 3,471; NI 18,930 x 8% = 1,514.40;
    // take-home 24,939.60, a month 2,078.30: 2,078. 2,078 - 2,107 = -29.
    expect(selectPayChange(page(32_000), -500)?.monthly).toBe(-29);
  });

  it("a change of £0 is no change", () => {
    expect(selectPayChange(page(32_000), 0)).toBeNull();
    expect(selectPayChange(page(32_000), Number.NaN)).toBeNull();
  });

  it("a fall is held one £500 step above £0 pay: at most £9,500 less on £10,000", () => {
    // £10,000: under the Personal Allowance and the NI threshold; pension 500 (41.67: 42); pay
    // 833.33 (833); take-home 9,500 a year, 791.67 a month: 792, so the pound of rounding comes
    // off the pension part: 41. £500: pension 25 (2.08: 2); pay 41.67 (42); take-home 475, a
    // month 39.58: 40. Change: take-home 40 - 792 = -752, pension 2 - 41 = -39.
    const lowest = selectPayChange(page(10_000), -9500);
    expect(selectPayChange(page(10_000), -20_000)).toEqual(lowest);
    expect(selectPayChange(page(10_000), -10_000)).toEqual(lowest);
    expect(lowest?.parts.pension).toBe(-39);
    expect(lowest?.monthly).toBe(-752);
  });

  it("is null with no saved estimate to start from", () => {
    expect(selectPayChange(page(null), 5000)).toBeNull();
    expect(selectPayChange(page(40_000, { pensionPercent: null }), 5000)).toBeNull();
  });

  it("is null on a typed take-home, which has no salary to change", () => {
    expect(selectPayChange(page(null, { monthlyTakeHome: 2500 }), 5000)).toBeNull();
  });

  it("changes no saved figure", () => {
    const p = page(32_000);
    selectPayChange(p, 10_000);
    selectPayChange(p, -10_000);
    expect(p.savedSalary).toBe(32_000);
    expect(p.facts.annualSalary).toBe(32_000);
    expect(workedOut(p).takeHome.monthlyParts.takeHome).toBe(2107);
  });
});

describe("selectPayPage outside the UK", () => {
  it("shows the typed take-home, works nothing out and offers no what-if", () => {
    const p = page(40_000, { country: "IE", monthlyTakeHome: 2500 });
    expect(p.state).toMatchObject({ kind: "typed" });
    expect(p.worksOutPay).toBe(false);
    expect(selectPayChange(p, 5000)).toBeNull();
  });

  it("asks for the take-home when none is typed, even with a UK salary saved", () => {
    expect(page(40_000, { country: "IE" }).state).toEqual({ kind: "noTakeHome" });
    expect(page(null, { country: "IE" }).state).toEqual({ kind: "noTakeHome" });
  });

  it("works pay out in the UK", () => {
    expect(page(40_000, { country: "GB" }).worksOutPay).toBe(true);
    expect(page(40_000).worksOutPay).toBe(true);
  });
});
