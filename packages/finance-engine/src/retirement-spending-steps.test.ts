import { describe, expect, it } from "vite-plus/test";
import { calculateRetirementPlan } from "./retirement.js";
import type { RetirementPlanInput } from "./retirement.js";

/**
 * Spending that changes with age. The figures were worked in Python, apart from the engine, and
 * signed by the fable-decider on 23 December 2026 (cases 1 to 4): each pot is drawn in proportion
 * to that year's spending, `P / sum(T_j / (1 + r)^j)`, and is used up at the end of the plan.
 */
const flat = { growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 }, inflationRate: 0.02 };
const band = { growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 }, inflationRate: 0.02 };
const tax = { taxYear: "2026/27" };

const isaPlan = (balanceGbp: number, over: Partial<RetirementPlanInput> = {}) =>
  calculateRetirementPlan({
    currentAge: 67,
    retirementAge: 67,
    planToAge: 87,
    accounts: [{ type: "ISA", balanceGbp }],
    target: 26_000,
    spendingSteps: [{ fromAge: 75, yearlyAmount: 20_000 }],
    assumptions: flat,
    tax,
    ...over,
  });
const atAge = (plan: ReturnType<typeof calculateRetirementPlan>, age: number) => {
  const row = plan.yearlySchedule.find((r) => r.age === age);
  if (!row) {
    throw new Error(`No year at ${age}`);
  }
  return row;
};

/** Case 4: a change at State Pension age, with this forecast. */
const pensionPlan = (annualForecastGbp: number) =>
  calculateRetirementPlan({
    currentAge: 65,
    retirementAge: 65,
    planToAge: 90,
    pensionAccessAge: 55,
    accounts: [{ type: "Pension", balanceGbp: 400_000 }],
    target: 28_000,
    spendingSteps: [{ fromAge: 67, yearlyAmount: 22_000 }],
    statePension: { statePensionAge: 67, annualForecastGbp },
    assumptions: flat,
    tax,
  });

describe("spending that changes with age", () => {
  it("case 1: with no growth, the pot pays exactly the spending it covers", () => {
    const plan = isaPlan(448_000);
    expect(atAge(plan, 67).grossYearlyIncome.middle).toBe(26_000);
    expect(atAge(plan, 74).grossYearlyIncome.middle).toBe(26_000);
    expect(atAge(plan, 75).grossYearlyIncome.middle).toBe(20_000);
    expect(atAge(plan, 86).grossYearlyIncome.middle).toBe(20_000);
    expect(plan.differenceYearlyAfterTax?.middle).toBe(0);
    expect(plan.spendingSteps).toEqual([{ fromAge: 75, yearlyAmount: 20_000 }]);
    // A larger pot pays more in the same proportion.
    const more = isaPlan(470_400);
    expect(atAge(more, 67).grossYearlyIncome.middle).toBe(27_300);
    expect(atAge(more, 75).grossYearlyIncome.middle).toBe(21_000);
    expect(more.differenceYearlyAfterTax?.middle).toBe(1300);
    expect(isaPlan(470_400, { spendingSteps: [] }).estimatedYearlyIncomeGbp.middle).toBe(23_520);
  });

  it("case 2: with growth, in each growth case", () => {
    const plan = isaPlan(400_000, { assumptions: band });
    expect(atAge(plan, 67).grossYearlyIncome).toEqual({
      lower: 23_214.29,
      middle: 30_463.06,
      higher: 38_656.2,
    });
    expect(atAge(plan, 75).grossYearlyIncome).toEqual({
      lower: 17_857.14,
      middle: 23_433.13,
      higher: 29_735.54,
    });
    expect(plan.differenceYearly).toEqual({
      lower: -2785.71,
      middle: 4463.06,
      higher: 12_656.2,
    });
  });

  it("case 3: pensions that join later are drawn over their own years", () => {
    const plan = calculateRetirementPlan({
      currentAge: 55,
      retirementAge: 55,
      planToAge: 85,
      pensionAccessAge: 57,
      accounts: [
        { type: "ISA", balanceGbp: 150_000 },
        { type: "Pension", balanceGbp: 300_000 },
      ],
      target: 30_000,
      spendingSteps: [{ fromAge: 70, yearlyAmount: 24_000 }],
      assumptions: band,
      tax,
    });
    const year = (age: number) => {
      const row = atAge(plan, age);
      return [
        row.pensionWithdrawalYearly.middle,
        row.grossYearlyIncome.middle,
        row.taxFreePensionYearly?.middle,
        row.taxableIncomeYearly?.middle,
        row.incomeTaxYearly?.middle,
        row.yearlyIncomeAfterTax?.middle,
      ];
    };
    expect(year(55)).toEqual([0, 8242.65, 0, 0, 0, 8242.65]);
    expect(year(57)).toEqual([18_424.2, 26_666.85, 4606.05, 13_818.15, 249.63, 26_417.22]);
    expect(year(70)).toEqual([14_739.36, 21_333.48, 3684.84, 11_054.52, 0, 21_333.48]);
    expect(plan.differenceYearlyAfterTax?.middle).toBe(-21_757.35);
    expect(plan.differenceFromPensionAccessAgeYearlyAfterTax?.middle).toBe(-3582.78);
    expect(plan.annualPensionWithdrawalGbp.middle).toBe(18_424.2);
    expect(plan.annualOtherPotIncomeGbp.middle).toBe(8242.65);
  });

  it("case 4: a change at State Pension age compares that year with the new spending", () => {
    const plan = pensionPlan(12_000);
    expect(atAge(plan, 65).pensionWithdrawalYearly.middle).toBe(19_928.83);
    expect(atAge(plan, 65).incomeTaxYearly?.middle).toBe(475.32);
    expect(plan.differenceYearlyAfterTax?.middle).toBe(-8546.49);
    expect(atAge(plan, 67).pensionWithdrawalYearly.middle).toBe(15_658.36);
    expect(plan.estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp?.middle).toBe(25_423.61);
    expect(plan.differenceFromStatePensionAgeYearlyAfterTax?.middle).toBe(3423.61);
    expect(pensionPlan(12_547.6).differenceFromStatePensionAgeYearlyAfterTax?.middle).toBe(3861.69);
  });

  it("draws every savings account at its own rate until each is used up", () => {
    const plan = isaPlan(0, {
      planToAge: 69,
      accounts: [
        { type: "Saving", balanceGbp: 10_000, interestRatePct: 2 },
        { type: "Saving", balanceGbp: 10_000, interestRatePct: 104 },
      ],
      target: 20_000,
      spendingSteps: [{ fromAge: 68, yearlyAmount: 10_000 }],
    });
    // Real 0%: 10,000 shared 2 to 1. Real 100%: 10,000 / (2/2 + 1/4) = 8,000, so 16,000 and 8,000.
    expect(atAge(plan, 67).grossYearlyIncome.middle).toBe(22_666.67);
    expect(atAge(plan, 68).grossYearlyIncome.middle).toBe(11_333.33);
  });

  it("changes nothing when there is nothing to change", () => {
    const without = isaPlan(400_000, { assumptions: band, spendingSteps: undefined });
    expect(without.incomeFollowsSpending).toBe(false);
    for (const spendingSteps of [
      null,
      [],
      // At or after the end of the plan, or not an amount.
      [{ fromAge: 87, yearlyAmount: 20_000 }],
      [{ fromAge: 75, yearlyAmount: 0 }],
    ]) {
      expect(isaPlan(400_000, { assumptions: band, spendingSteps })).toEqual(without);
    }
    // The same amount is listed, and every figure is the even one.
    const same = [{ fromAge: 75, yearlyAmount: 26_000 }];
    expect(isaPlan(400_000, { assumptions: band, spendingSteps: same })).toEqual({
      ...without,
      spendingSteps: same,
    });
    // No target, no comparison and no shape.
    for (const target of [null, 0]) {
      const plan = isaPlan(400_000, { target });
      expect(plan.spendingSteps).toEqual([]);
      expect(plan).toEqual(isaPlan(400_000, { target, spendingSteps: [] }));
    }
  });

  it("a change at or before the retirement age applies from the start", () => {
    for (const fromAge of [60, 67]) {
      const plan = isaPlan(400_000, { spendingSteps: [{ fromAge, yearlyAmount: 18_000 }] });
      expect(plan.targetYearlyIncome).toBe(18_000);
      expect(plan.spendingSteps).toEqual([]);
      // 400,000 / 20: spending is the same every year, so the drawdown is even.
      expect(plan.estimatedYearlyIncomeGbp.middle).toBe(20_000);
      expect(plan.differenceYearly?.middle).toBe(2000);
    }
  });

  it("takes changes in any order, the latest by each age", () => {
    const plan = isaPlan(236_000, {
      planToAge: 77,
      spendingSteps: [
        { fromAge: 75, yearlyAmount: 14_000 },
        { fromAge: 70, yearlyAmount: 26_000 },
        { fromAge: 60, yearlyAmount: 26_000 },
      ],
    });
    // 8 * 26,000 + 2 * 14,000 = 236,000.
    expect(atAge(plan, 70).grossYearlyIncome.middle).toBe(26_000);
    expect(atAge(plan, 75).grossYearlyIncome.middle).toBe(14_000);
    expect(plan.spendingSteps.map((s) => s.fromAge)).toEqual([70, 75]);
  });

  it("uses the last year of the plan for a State Pension that starts after it", () => {
    const plan = isaPlan(448_000, {
      statePension: { statePensionAge: 90, annualForecastGbp: 10_000 },
    });
    expect(plan.estimatedYearlyIncomeFromStatePensionAgeGbp?.middle).toBe(30_000);
    expect(plan.differenceFromStatePensionAgeYearly?.middle).toBe(10_000);
  });
});
