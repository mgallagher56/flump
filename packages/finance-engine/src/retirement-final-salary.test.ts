import { describe, expect, it } from "vite-plus/test";
import { calculateRetirementPlan, finalSalaryAtAge } from "./retirement.js";
import type { RetirementFinalSalaryPension, RetirementPlanInput } from "./retirement.js";

/**
 * Final salary pensions. The figures in the first table were worked by hand from the published
 * 2026 to 2027 rates, apart from the engine, by the fable-decider on 23 December 2026.
 */
const flat = { growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 }, inflationRate: 0.02 };

const pension = (over: Partial<RetirementFinalSalaryPension> = {}) => ({
  fromAge: 65,
  yearlyAmount: 10_000,
  risesWithPrices: true,
  paidFromSalary: false,
  ...over,
});

const planOf = (
  finalSalaryPensions: Array<RetirementFinalSalaryPension>,
  over: Partial<RetirementPlanInput> = {},
) =>
  calculateRetirementPlan({
    currentAge: 55,
    retirementAge: 65,
    planToAge: 85,
    accounts: [],
    statePension: { statePensionAge: 67, annualForecastGbp: 12_000 },
    assumptions: flat,
    tax: { taxYear: "2026/27" },
    finalSalaryPensions,
    ...over,
  });

const figuresAt = (plan: ReturnType<typeof calculateRetirementPlan>, age: number) => {
  const year = plan.yearlySchedule.find((r) => r.age === age);
  return [
    year?.grossYearlyIncome.middle,
    year?.incomeTaxYearly?.middle,
    year?.yearlyIncomeAfterTax?.middle,
  ];
};

const level = pension({ risesWithPrices: false });
const pot = { accounts: [{ type: "Pension", balanceGbp: 100_000 }] };
const two = [pension({ yearlyAmount: 30_000 }), pension({ fromAge: 67, yearlyAmount: 20_000 })];

describe("final salary pensions", () => {
  it.each([
    ["a, rises", [pension()], {}, 65, [10_000, 0, 10_000]],
    ["a, rises", [pension()], {}, 67, [22_000, 1886, 20_114]],
    ["b, stays the same", [level], {}, 65, [10_000, 0, 10_000]],
    ["b, stays the same", [level], {}, 67, [21_611.69, 1808.34, 19_803.35]],
    ["b, stays the same", [level], {}, 84, [18_864.31, 1258.86, 17_605.45]],
    ["c, from 60", [{ ...level, fromAge: 60 }], {}, 65, [9057.31, 0, 9057.31]],
    ["c, from 60", [{ ...level, fromAge: 60 }], {}, 67, [20_705.6, 1627.12, 19_078.48]],
    ["d, from 68", [pension({ fromAge: 68 })], {}, 65, [0, 0, 0]],
    ["d, from 68", [pension({ fromAge: 68 })], {}, 67, [12_000, 0, 12_000]],
    ["d, from 68", [pension({ fromAge: 68 })], {}, 68, [22_000, 1886, 20_114]],
    ["e, with a pot", [pension()], pot, 65, [15_000, 236, 14_764]],
    ["e, with a pot", [pension()], pot, 67, [27_000, 2636, 24_364]],
    ["f, two pensions", two, {}, 65, [30_000, 3486, 26_514]],
    ["f, two pensions", two, {}, 67, [62_000, 12_232, 49_768]],
  ])("signed case %s", (_name, pensions, over, age, expected) => {
    expect(figuresAt(planOf(pensions, over), age)).toEqual(expected);
  });

  it("is in the first year's income, the income from State Pension age and the split", () => {
    const plan = planOf([pension()], { ...pot, target: 14_000 });
    expect(plan.estimatedYearlyIncomeAfterTaxGbp?.middle).toBe(14_764);
    expect(plan.differenceYearlyAfterTax?.middle).toBe(764);
    expect(plan.estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp?.middle).toBe(24_364);
    expect(plan.incomeAfterTaxBySource).toEqual({
      age: 67,
      statePensionGbp: 12_000,
      pensionsGbp: { lower: 12_364, middle: 12_364, higher: 12_364 },
      otherPotsGbp: { lower: 0, middle: 0, higher: 0 },
    });
    // Never a pot: no balance for it anywhere.
    expect(plan.projectedPotByGroupGbp.pensions.middle).toBe(100_000);
  });

  it("splits by source in the year the last pension starts", () => {
    const plan = planOf([pension({ fromAge: 70 })]);
    expect(plan.incomeAfterTaxBySource?.age).toBe(70);
    expect(plan.incomeAfterTaxBySource?.pensionsGbp.middle).toBe(8114);
  });

  it("joins the income from the age pension accounts can be used", () => {
    const plan = planOf([pension({ fromAge: 50 })], {
      ...pot,
      currentAge: 50,
      retirementAge: 50,
      planToAge: 77,
      pensionAccessAge: 57,
      statePension: null,
    });
    expect(plan.estimatedYearlyIncomeGbp.middle).toBe(10_000);
    expect(plan.estimatedYearlyIncomeFromPensionAccessAgeGbp?.middle).toBe(15_000);
  });

  it("one already being paid loses value from now, not from when it started", () => {
    // Aged 62, paid since 60: £10,000 today is 10,000 / 1.02^3 at 65.
    const paid = { ...level, fromAge: 60 };
    expect(finalSalaryAtAge(paid, 65, 62, 0.02)).toBe(9423.22);
    expect(finalSalaryAtAge(paid, 59, 55, 0.02)).toBe(0);
  });

  it("leaves out one paid from the age the plan ends, and says so in the result", () => {
    const plan = planOf([pension({ fromAge: 75 })], { planToAge: 75 });
    expect(figuresAt(plan, 74)).toEqual([12_000, 0, 12_000]);
    expect(plan.incomeAfterTaxBySource?.age).toBe(67);
    expect(plan.finalSalaryPensions[0]?.insidePlan).toBe(false);
  });

  it("does not follow spending that changes with age", () => {
    const steps = { target: 30_000, spendingSteps: [{ fromAge: 75, yearlyAmount: 10_000 }] };
    const plan = planOf([pension()], { ...pot, ...steps });
    expect(plan.yearlySchedule.map((r) => r.finalSalaryYearlyGbp)).toEqual(
      Array.from({ length: 20 }, () => 10_000),
    );
  });

  it("changes nothing when there is none", () => {
    expect(planOf([], pot)).toEqual(planOf([], { ...pot, finalSalaryPensions: null }));
  });
});
