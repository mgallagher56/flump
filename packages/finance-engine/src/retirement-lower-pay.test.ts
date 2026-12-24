import { describe, expect, it } from "vite-plus/test";
import type { BuildRetirementPlanInputArgs } from "./retirement-input.js";
import { selectRetirementPage, selectRetirementScenario } from "./retirement-page.js";
import type { RetirementScenarioValues } from "./retirement-page.js";
import { calculateRetirementPlan } from "./retirement.js";
import type { RetirementPlanInput } from "./retirement.js";

/**
 * Lower pay before retirement (the `retirementLowerPay` what-if). The figures were worked in
 * Python, apart from the engine, and signed by the fable-decider on 23 December 2026: £48,000 at
 * 5% and 3% is £320 a month, £28,800 is £192 a month, 60 months of each, added at each month end.
 */
const plan = (over: Partial<RetirementPlanInput> = {}): RetirementPlanInput => ({
  currentAge: 55,
  retirementAge: 65,
  planToAge: 90,
  pensionAccessAge: 57,
  accounts: [],
  workplacePension: { annualSalary: 48_000, employeePercent: 5, employerPercent: 3 },
  assumptions: { growthRates: { lower: 0.02, middle: 0.05, higher: 0.08 }, inflationRate: 0.02 },
  ...over,
});
const lowerPay = { fromAge: 60, annualSalary: 28_800 };
/** The lower case's pot at retirement, where growth equals inflation. */
const pot = (fromAge: number, annualSalary: number) =>
  calculateRetirementPlan(plan({ lowerPay: { fromAge, annualSalary } })).projectedPotAtRetirementGbp
    .lower;

describe("lower pay before retirement: the projection", () => {
  it("pays in on the saved salary to 60 and on the lower pay from 60", () => {
    const result = calculateRetirementPlan(plan({ lowerPay }));
    expect(result.projectedPotAtRetirementGbp).toEqual({
      lower: 30_720,
      middle: 36_236.47,
      higher: 42_809.81,
    });
    expect(result.annualPensionWithdrawalGbp).toEqual({
      lower: 1228.8,
      middle: 2067.37,
      higher: 3311.53,
    });
    expect(result.accumulation[5]?.potGbp).toEqual({
      lower: 19_200,
      middle: 20_636.19,
      higher: 22_171.88,
    });
    expect(result.accumulation[5]?.paidInGbp).toBe(19_200);
    expect(result.accumulation[10]?.paidInGbp).toBe(30_720);
    // What is paid in now does not change.
    expect(result.pensionPaidInYearlyGbp).toBe(3840);
  });

  it("without it, the saved salary counts until retirement", () => {
    const saved = calculateRetirementPlan(plan());
    expect(saved.projectedPotAtRetirementGbp).toEqual({
      lower: 38_400,
      middle: 44_490.95,
      higher: 51_678.56,
    });
    expect(calculateRetirementPlan(plan({ lowerPay: null }))).toEqual(saved);
    // The same pay is no change at all.
    expect(
      calculateRetirementPlan(plan({ lowerPay: { fromAge: 60, annualSalary: 48_000 } })),
    ).toEqual(saved);
  });

  it("keeps the qualifying earnings choice on the lower pay", () => {
    const workplacePension = {
      annualSalary: 48_000,
      employeePercent: 5,
      employerPercent: 3,
      useQualifyingEarnings: true,
    };
    // 41,760 then 22,560 of pay that counts: £278.40, then £150.40 a month.
    expect(
      calculateRetirementPlan(plan({ workplacePension, lowerPay })).projectedPotAtRetirementGbp,
    ).toEqual({ lower: 25_728, middle: 30_452.65, higher: 36_091.6 });
  });

  it("counts from today, and no contributions once pay stops", () => {
    // 120 months at £192.
    expect(pot(55, 28_800)).toBe(23_040);
    // 60 months at £320, then nothing.
    expect(pot(60, 0)).toBe(19_200);
  });

  it("leaves monthly amounts saved on accounts and extra contributions as they are", () => {
    const result = calculateRetirementPlan(
      plan({
        lowerPay,
        accounts: [{ type: "Pension", balanceGbp: 1000, monthlyContributionGbp: 100 }],
        additionalMonthlyPensionContributionGbp: 50,
      }),
    );
    // 30,720 + 1,000 + 120 * 100 + 120 * 50.
    expect(result.projectedPotAtRetirementGbp.lower).toBe(49_720);
  });
});

const now = new Date("2026-12-23T12:00:00Z");
const formatPounds = (n: number) => `£${n.toLocaleString("en-GB")}`;
const args = (over: Partial<BuildRetirementPlanInputArgs> = {}): BuildRetirementPlanInputArgs => ({
  plan: {
    retirementAge: 65,
    planToAge: 90,
    growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 },
    inflationRate: 0.02,
  },
  birthYear: 1971,
  now,
  accounts: [],
  workplacePension: { annualSalary: 48_000, employeePercent: 5, employerPercent: 3 },
  taxRegion: "ENGLAND",
  ...over,
});
const scenarioOf = (
  values: Partial<RetirementScenarioValues>,
  planArgs: BuildRetirementPlanInputArgs = args(),
) => {
  const page = selectRetirementPage({ planArgs, accountDetails: [], formatPounds });
  return selectRetirementScenario({
    page,
    planArgs,
    values: { ...page.scenarioSeed, ...values },
    isModified: Object.keys(values).length > 0,
    contributionEdited: false,
    offersLowerPay: true,
    now,
    formatPounds,
  });
};

describe("lower pay before retirement: the what-if", () => {
  it("shows the lower income, the change, and what is not changed", () => {
    const view = scenarioOf({ lowerPayFromAge: 60, lowerPayYearly: 28_800 });
    // 30,720 / 25 = 1,228.80 against 38,400 / 25 = 1,536.
    expect(view.resultFigure).toBe("~£1,230");
    expect(view.note).toContain("Change from your saved plan: ~£307 a year less.");
    expect(view.lowerPay).toEqual({
      offered: true,
      needsWorkplace: false,
      errors: {},
      notes: [
        "Workplace pension contributions are worked out on the lower pay from age 60, at the same rates. This assumes you stay in your workplace pension and your employer keeps paying in.",
        "Monthly amounts saved on your accounts stay as they are.",
        "Your State Pension figure is not changed here. It depends on the National Insurance record you build up. You can check your forecast on GOV.UK.",
      ],
    });
  });

  it("says no contributions are counted when pay stops", () => {
    const view = scenarioOf({ lowerPayFromAge: 60, lowerPayYearly: 0 });
    expect(view.resultFigure).toBe("~£768");
    expect(view.lowerPay.notes[0]).toBe(
      "No workplace pension contributions are counted from age 60.",
    );
  });

  it("changes nothing until both figures are typed", () => {
    for (const values of [
      { lowerPayFromAge: 60 },
      { lowerPayFromAge: 99 },
      { lowerPayYearly: 28_800 },
      { lowerPayYearly: 99_000 },
    ]) {
      const view = scenarioOf(values);
      expect(view.result).toEqual(scenarioOf({}).result);
      expect(view.lowerPay.notes).toEqual([]);
      expect(view.lowerPay.errors).toEqual({});
    }
  });

  it("gives no result for an age or pay it cannot take, and says what it takes", () => {
    const age = "Enter an age from 55 to 64.";
    for (const lowerPayFromAge of [54, 65, 60.5]) {
      const view = scenarioOf({ lowerPayFromAge, lowerPayYearly: 28_800 });
      expect(view.lowerPay.errors).toEqual({ lowerPayFromAge: age });
      expect(view.resultFigure).toBeUndefined();
    }
    for (const lowerPayFromAge of [55, 64]) {
      expect(scenarioOf({ lowerPayFromAge, lowerPayYearly: 48_000 }).lowerPay.errors).toEqual({});
    }
    for (const lowerPayYearly of [-1, 48_000.01, Number.NaN]) {
      expect(scenarioOf({ lowerPayFromAge: 60, lowerPayYearly }).lowerPay.errors).toEqual({
        lowerPayYearly: "Enter an amount from £0 to your saved salary of £48,000.",
      });
    }
    expect(
      scenarioOf({ retirementAge: 56, lowerPayFromAge: 60, lowerPayYearly: 0 }).lowerPay.errors,
    ).toEqual({
      lowerPayFromAge: "Enter age 55, the last year before retirement.",
    });
  });

  it("follows the contribution and the pay that counts chosen in the zone", () => {
    const typed = { lowerPayFromAge: 60, lowerPayYearly: 28_800 };
    // 11% in all: 60 * £440 + 60 * £264 = 42,240, over 25 years.
    expect(scenarioOf({ ...typed, employeePercent: 8 }).resultFigure).toBe("~£1,690");
    // 60 * £278.40 + 60 * £150.40 = 25,728, over 25 years.
    expect(scenarioOf({ ...typed, useQualifyingEarnings: true }).resultFigure).toBe("~£1,030");
    // Pay under the band the scheme counts pays nothing in.
    expect(
      scenarioOf({ ...typed, lowerPayYearly: 6000, useQualifyingEarnings: true }).lowerPay.notes[0],
    ).toBe("No workplace pension contributions are counted from age 60.");
    // The fields stay while the contribution is tried at 0%.
    const onlyOwn = args({
      workplacePension: { annualSalary: 48_000, employeePercent: 5, employerPercent: 0 },
    });
    expect(scenarioOf({ employeePercent: 0 }, onlyOwn).lowerPay.offered).toBe(true);
  });

  it("takes a salary with pence as the pound it is shown as", () => {
    const pence = args({
      workplacePension: { annualSalary: 23_809.5, employeePercent: 5, employerPercent: 3 },
    });
    expect(
      scenarioOf({ lowerPayFromAge: 60, lowerPayYearly: 23_810 }, pence).lowerPay.errors,
    ).toEqual({});
  });

  it("says until when the amount above the annual allowance is paid in, and names the lower pay", () => {
    const high = args({
      workplacePension: { annualSalary: 200_000, employeePercent: 30, employerPercent: 10 },
    });
    const later = scenarioOf({ lowerPayFromAge: 60, lowerPayYearly: 20_000 }, high);
    expect(later.note).toContain("£80,000 a year is paid into pensions until age 60. The standard");
    expect(later.drawer?.workplaceLine).toMatch(
      / In this illustration, pay is £20,000 a year from age 60\.$/,
    );
    // From today, £8,000 a year is what is paid in: under the allowance.
    expect(scenarioOf({ lowerPayFromAge: 55, lowerPayYearly: 20_000 }, high).note).not.toContain(
      "annual allowance",
    );
  });

  it("counts for nothing while the area is off", () => {
    const page = selectRetirementPage({ planArgs: args(), accountDetails: [], formatPounds });
    const view = selectRetirementScenario({
      page,
      planArgs: args(),
      values: { ...page.scenarioSeed, lowerPayFromAge: 60, lowerPayYearly: 28_800 },
      isModified: true,
      contributionEdited: false,
      now,
      formatPounds,
    });
    expect(view.result).toEqual(scenarioOf({}).result);
    expect(view.lowerPay.offered).toBe(false);
    expect(view.lowerPay.needsWorkplace).toBe(false);
  });

  it("is not offered without contributions to lower, or with no year left before retirement", () => {
    const typed = { lowerPayFromAge: 60, lowerPayYearly: 28_800 };
    const none = { offered: false, errors: {}, notes: [] };
    const noSalary = scenarioOf(typed, args({ workplacePension: null }));
    expect(noSalary.lowerPay).toEqual({ ...none, needsWorkplace: true });
    const noRates = args({
      workplacePension: { annualSalary: 48_000, employeePercent: 0, employerPercent: 0 },
    });
    expect(scenarioOf(typed, noRates).lowerPay).toEqual({ ...none, needsWorkplace: true });
    expect(scenarioOf({ ...typed, retirementAge: 55 }).lowerPay).toEqual({
      ...none,
      needsWorkplace: false,
    });
  });
});
