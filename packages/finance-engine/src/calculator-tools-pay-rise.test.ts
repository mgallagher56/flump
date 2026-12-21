import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  deductionRowsShown,
  hasPence,
  joinStudentLoanPlans,
  PAY_RISE_DELTA_GROSS,
  PAY_RISE_EXTRA_PENSION_START,
  PAY_RISE_LIMITS,
  parseStudentLoanPlans,
  payRiseExampleValues,
  payRiseSavedValues,
  payRiseScenario,
  payRiseTool,
  penceDigits,
  resolvePayRiseYear,
  STUDENT_LOAN_PLAN_ORDER,
} from "./calculator-tools-pay-rise.js";
import type { PayRiseValues } from "./calculator-tools-pay-rise.js";

const TODAY = new Date("2026-12-04T12:00:00Z");

beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"] });
  vi.setSystemTime(TODAY);
});
afterEach(() => {
  vi.useRealTimers();
});

const BASE: PayRiseValues = {
  grossPay: 39_000,
  bonus: 0,
  region: "ENGLAND_NI_WALES",
  pensionMethod: "none",
  pensionAmount: 0,
  studentLoans: "",
  childBenefit: false,
  children: 1,
  taxYear: "2026/27",
  extraPension: 0,
};

describe("the pay rise tool's fixed values", () => {
  it("keeps web's limits, the £1,000 rise, the chart's range and the extra pension start", () => {
    expect(PAY_RISE_LIMITS).toEqual({
      grossPay: { min: 0, max: 150_000, step: 500 },
      bonus: { min: 0, max: 50_000, step: 500 },
      pensionAmount: { min: 0, max: 40_000, step: 100 },
      children: { min: 1, max: 6, step: 1 },
      extraPension: { min: 0, max: 20_000, step: 100 },
    });
    expect(PAY_RISE_DELTA_GROSS).toBe(1000);
    expect(PAY_RISE_EXTRA_PENSION_START).toBe(1000);
    expect(STUDENT_LOAN_PLAN_ORDER).toEqual(["plan1", "plan2", "plan4", "plan5", "postgrad"]);
  });

  it("starts from the £39,000 example in today's rates year", () => {
    expect(payRiseExampleValues()).toEqual(BASE);
    expect(payRiseExampleValues(new Date("2027-05-01T12:00:00Z")).taxYear).toBe("2027/28");
  });
});

describe("student loan plans", () => {
  it("reads and joins plans in plan order, dropping anything else", () => {
    expect(parseStudentLoanPlans("")).toEqual([]);
    expect(parseStudentLoanPlans("postgrad+plan2+plan9")).toEqual(["plan2", "postgrad"]);
    expect(joinStudentLoanPlans(["postgrad", "zzz", "plan1"])).toBe("plan1+postgrad");
    expect(joinStudentLoanPlans([])).toBe("");
    expect(joinStudentLoanPlans([undefined, "plan4"])).toBe("plan4");
  });
});

describe("payRiseScenario", () => {
  it("floors pay, bonus and pension, keeps published plans and rounds children up to 1", () => {
    // 2.6 children rounds to 3; plan9 is not a plan. A method of none adds no pension.
    expect(
      payRiseScenario({
        ...BASE,
        grossPay: -1,
        bonus: -5,
        studentLoans: "postgrad+plan2+plan9",
        childBenefit: true,
        children: 2.6,
      }),
    ).toEqual({
      taxYear: "2026/27",
      region: "ENGLAND_NI_WALES",
      salary: 0,
      bonus: 0,
      studentLoans: ["plan2", "postgrad"],
      childBenefit: { children: 3 },
    });
    expect(
      payRiseScenario({
        ...BASE,
        pensionMethod: "net-pay",
        pensionAmount: -5,
        childBenefit: true,
        children: 0,
      }),
    ).toMatchObject({ pension: { method: "net-pay", amount: 0 }, childBenefit: { children: 1 } });
  });

  it("leaves out a plan with no threshold for the year, and an unknown year is today's", () => {
    // Plan 1 has no published 2027/28 threshold.
    expect(
      payRiseScenario({ ...BASE, taxYear: "2027/28", studentLoans: "plan1+plan2" }),
    ).toMatchObject({ taxYear: "2027/28", studentLoans: ["plan2"] });
    expect(resolvePayRiseYear("x")).toBe("2026/27");
    expect(resolvePayRiseYear("2024/25")).toBe("2024/25");
  });
});

describe("payRiseTool", () => {
  it("works out the next £1,000 at the example pay", () => {
    // 2026/27, England, £39,000: Income Tax 20% = £200 and NI 8% = £80, so £720 is kept.
    const tool = payRiseTool(BASE, TODAY);
    expect(tool.delta.deltaTakeHome).toBe(720);
    expect(tool.delta.components.incomeTax).toBe(200);
    expect(tool.delta.components.nationalInsurance).toBe(80);
    expect(tool).toMatchObject({
      year: "2026/27",
      takeHomeDigits: 0,
      refusal: null,
      workedRegion: "ENGLAND_NI_WALES",
      pension: null,
      loanLeftOut: null,
      unverified: false,
      banner: { isFallback: false, kind: undefined, calendarYear: "2026/27" },
    });
  });

  it("takes both student loans above the higher rate line", () => {
    // £61,500: Income Tax 40% = £400, NI 2% = £20, Plan 2 9% = £90 and postgraduate 6% = £60,
    // so 1,000 - 570 = £430 is kept.
    const tool = payRiseTool({ ...BASE, grossPay: 61_500, studentLoans: "postgrad+plan2" }, TODAY);
    expect(tool.delta.components.studentLoan).toBe(150);
    expect(tool.delta.deltaTakeHome).toBe(430);
    // Both plans have a 2026/27 threshold, so neither is left out.
    expect(tool.loanLeftOut).toBeNull();
  });

  it("shows pence when the next £1,000 crosses the allowance", () => {
    // £12,000 to £13,000 crosses £12,570 for tax and NI: 430 x 20% = £86 and 430 x 8% = £34.40,
    // so £879.60 is kept, with pence.
    const tool = payRiseTool({ ...BASE, grossPay: 12_000 }, TODAY);
    expect(tool.delta.deltaTakeHome).toBe(879.6);
    expect(tool.takeHomeDigits).toBe(2);
  });

  it("says which chosen plan is left out for the year", () => {
    const tool = payRiseTool({ ...BASE, taxYear: "2027/28", studentLoans: "plan1+plan2" }, TODAY);
    expect(tool.loanLeftOut).toBe(
      "The 2027/28 repayment threshold for this student loan plan is not published yet, so repayments are not included.",
    );
    expect(tool.plansForYear).not.toContain("plan1");
    expect(tool.banner).toEqual({
      isFallback: false,
      kind: "provisional",
      calendarYear: "2027/28",
    });
    // 2027/28 is provisional, not signed off, so the figures are an unverified estimate.
    expect(tool.unverified).toBe(true);
  });

  it("shows the fallback only for the year standing in for today's", () => {
    // 1 June 2028 is in 2028/29, which has no rates; 2027/28 stands in for it.
    const afterLatest = new Date("2028-06-01T12:00:00Z");
    expect(payRiseTool({ ...BASE, taxYear: "2027/28" }, afterLatest).banner).toEqual({
      isFallback: true,
      kind: undefined,
      calendarYear: "2028/29",
    });
    expect(payRiseTool(BASE, afterLatest).banner).toEqual({
      isFallback: false,
      kind: undefined,
      calendarYear: "2028/29",
    });
  });

  it("refuses Scotland without Scottish rates and works the rest on the UK bands", () => {
    const tool = payRiseTool({ ...BASE, region: "SCOTLAND", taxYear: "2027/28" }, TODAY);
    expect(tool.refusal?.notice).toBe(
      "Scottish Income Tax rates for 2027/28 are not published yet, so there is no estimate for this year.",
    );
    expect(tool.workedRegion).toBe("ENGLAND_NI_WALES");
    expect(tool.scenario.region).toBe("ENGLAND_NI_WALES");
    expect(payRiseTool({ ...BASE, region: "SCOTLAND" }, TODAY).workedRegion).toBe("SCOTLAND");
  });

  it("works out the extra pension only when one is set", () => {
    const tool = payRiseTool({ ...BASE, extraPension: 2500 }, TODAY);
    // Modelled as salary sacrifice: the whole £2,500 reaches the pension.
    expect(tool.pension?.deltaPensionGross).toBe(2500);
    expect(payRiseTool({ ...BASE, extraPension: 0 }, TODAY).pension).toBeNull();
  });
});

describe("the deductions list", () => {
  it("finds pence once rounded to the penny, either sign", () => {
    expect(hasPence(0)).toBe(false);
    expect(hasPence(80)).toBe(false);
    expect(hasPence(-1)).toBe(false);
    expect(hasPence(0.01)).toBe(true);
    expect(hasPence(79.5)).toBe(true);
    expect(hasPence(-0.5)).toBe(true);
    // 1.004 rounds to 100 pence: whole pounds.
    expect(hasPence(1.004)).toBe(false);
  });

  it("shows every figure with pence when any has some", () => {
    expect(penceDigits([1000, 720, 200, 80])).toBe(0);
    expect(penceDigits([1000, 720.5, 200, 79.5])).toBe(2);
    expect(penceDigits([])).toBe(0);
  });

  it("lists only the deductions above zero, in order", () => {
    const rows = [{ key: "incomeTax" }, { key: "studentLoan" }, { key: "pension" }] as const;
    expect(
      deductionRowsShown(rows, { incomeTax: 200, studentLoan: 0, pension: -1 }).map((r) => r.key),
    ).toEqual(["incomeTax"]);
  });
});

describe("payRiseSavedValues", () => {
  // Ported from web's nextPoundSavedValues characterisation (removed with the take-home page's
  // explorer, 10 December 2026); the phone's Pay hand-over still seeds the calculator from here.
  it("rounds half a pound up", () => {
    // £30,010 at 5% = 1,500.50, rounded to £1,501.
    expect(
      payRiseSavedValues({
        salary: 30_010,
        isSalarySacrifice: true,
        pensionPercent: 5,
        taxYear: "2026/27",
      }),
    ).toMatchObject({ pensionMethod: "salary-sacrifice", pensionAmount: 1501, studentLoans: "" });
  });

  it("drops unknown plan strings and puts the rest in plan order", () => {
    // Saved as Postgraduate, junk, Plan 5: read as Plan 5 then Postgraduate.
    expect(
      payRiseSavedValues({
        salary: 41_250,
        taxRegion: "ENGLAND",
        studentLoanPlans: ["POSTGRAD", "not a plan", "PLAN_5"],
        isSalarySacrifice: false,
        pensionPercent: 7.5,
        taxYear: "2025/26",
      }).studentLoans,
    ).toBe("plan5+postgrad");
  });

  it("keeps the example pay and no pension when the saved salary is below zero", () => {
    // Only a salary above 0 counts as saved, so -£5 keeps the £39,000 example and no pension,
    // while the saved region and plan are kept.
    expect(
      payRiseSavedValues({
        salary: -5,
        taxRegion: "SCOTLAND",
        studentLoanPlan: "PLAN_4",
        isSalarySacrifice: true,
        pensionPercent: 10,
        taxYear: "2024/25",
      }),
    ).toEqual({
      grossPay: 39_000,
      bonus: 0,
      region: "SCOTLAND",
      pensionMethod: "none",
      pensionAmount: 0,
      studentLoans: "plan4",
      childBenefit: false,
      children: 1,
      taxYear: "2024/25",
      extraPension: 0,
    });
  });

  it("starts from saved pay, with the pension pounds from the percentage", () => {
    // £45,000 at 5% = £2,250, by salary sacrifice. Scotland stays Scotland.
    expect(
      payRiseSavedValues({
        salary: 45_000,
        taxRegion: "SCOTLAND",
        studentLoanPlans: ["POSTGRAD", "PLAN_2"],
        isSalarySacrifice: true,
        pensionPercent: 5,
        taxYear: "2026/27",
      }),
    ).toEqual({
      ...BASE,
      grossPay: 45_000,
      region: "SCOTLAND",
      studentLoans: "plan2+postgrad",
      pensionMethod: "salary-sacrifice",
      pensionAmount: 2250,
    });
  });

  it("rounds the pension pounds and uses the older single plan field", () => {
    // £41,250 at 7.5% = 3,093.75, rounded to £3,094; net pay; Wales reads as England, Wales or NI.
    expect(
      payRiseSavedValues({
        salary: 41_250,
        taxRegion: "WALES",
        studentLoanPlans: null,
        studentLoanPlan: "PLAN_1",
        isSalarySacrifice: false,
        pensionPercent: 7.5,
        taxYear: "2025/26",
      }),
    ).toMatchObject({
      grossPay: 41_250,
      region: "ENGLAND_NI_WALES",
      studentLoans: "plan1",
      pensionMethod: "net-pay",
      pensionAmount: 3094,
      taxYear: "2025/26",
    });
  });

  it("keeps the example pay and no pension without a saved salary", () => {
    expect(
      payRiseSavedValues({
        salary: 0,
        isSalarySacrifice: true,
        pensionPercent: 8,
        taxYear: "2026/27",
      }),
    ).toEqual(BASE);
  });
});

/**
 * The household's answer to whose income is higher (E34 C6) says whether the Child Benefit charge
 * is this person's. By hand, 2026/27, England, no pension, one child: Child Benefit 27.05 x 53 =
 * 1,433.65, rounded down to 1,433. At 70,000 the charge is 50% = 716.5 -> 716; at 71,000 it is
 * floor(11,000 / 200) = 55% = 788.15 -> 788, so the next 1,000 adds 72 of charge. Income Tax 40%
 * = 400 and NI 2% = 20. With the charge: 1,000 - 400 - 20 - 72 = 508. Without it: 580.
 */
describe("payRiseTool with the household's Child Benefit answer (E34 C6)", () => {
  const values: PayRiseValues = {
    ...BASE,
    grossPay: 70_000,
    bonus: 0,
    region: "ENGLAND_NI_WALES",
    pensionMethod: "none",
    pensionAmount: 0,
    studentLoans: "",
    childBenefit: true,
    children: 1,
    taxYear: "2026/27",
    extraPension: 0,
  };

  it("includes the charge when it falls on this person", () => {
    const tool = payRiseTool(values, TODAY, { claimantIsHigherEarner: true });
    expect(tool.delta.deltaTakeHome).toBe(508);
    expect(tool.scenario.childBenefit).toEqual({ children: 1, claimantIsHigherEarner: true });
  });

  it("leaves the charge out when it falls on the other member", () => {
    const tool = payRiseTool(values, TODAY, { claimantIsHigherEarner: false });
    expect(tool.delta.deltaTakeHome).toBe(580);
  });

  it("with no answer, keeps today's assumption that the charge is this person's", () => {
    expect(payRiseTool(values, TODAY).delta.deltaTakeHome).toBe(508);
    expect(payRiseTool(values, TODAY).scenario.childBenefit).toEqual({ children: 1 });
  });

  it("ignores the answer while Child Benefit is off", () => {
    const tool = payRiseTool({ ...values, childBenefit: false }, TODAY, {
      claimantIsHigherEarner: true,
    });
    expect(tool.scenario.childBenefit).toBeUndefined();
    expect(tool.delta.deltaTakeHome).toBe(580);
  });
});
