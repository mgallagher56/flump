import { describe, expect, it } from "vite-plus/test";
import { payRiseExampleValues, payRiseTool } from "./calculator-tools-pay-rise.js";
import {
  childBenefitRules,
  childBenefitIncomeLeavesOutPension,
  childBenefitStartingIncome,
  MAX_CHILD_BENEFIT_CHILDREN,
  savedChildBenefitChildren,
  selectChildBenefit,
} from "./child-benefit.js";
import { compareHouseholdAdjustedNetIncome } from "./household-income-comparison.js";
import type { ProfileFacts } from "./picture/input.js";
import { calculateCoupleHicbc } from "./uk-hicbc.js";
import { getUkTaxYearRules } from "./uk-tax-year.js";

/** 22 December 2026, inside the 2026/27 tax year. */
const NOW = new Date("2026-12-22T12:00:00Z");
const YEAR = "2026/27" as const;

const estimate = (children: number, higherIncome: number | null) =>
  selectChildBenefit({ children, higherIncome, taxYear: YEAR });

/**
 * Worked by hand from GOV.UK's 2026/27 rates: £27.05 a week for the eldest or only child and £17.90
 * for each other child (https://www.gov.uk/child-benefit/what-youll-get), and 53 weeks, because 6
 * April 2026 and 5 April 2027 are both Mondays. The charge is 1% for each full £200 over £60,000,
 * with the benefit, the per cent and the charge each rounded down (ITEPA 2003 s.681C).
 */
describe("selectChildBenefit", () => {
  it("works out the benefit for one, two and three children", () => {
    // 27.05 x 53 = 1,433.65.
    expect(estimate(1, null)).toMatchObject({ weekly: 27.05, weeks: 53, annual: 1433.65 });
    // 27.05 + 17.90 = 44.95; x 53 = 2,382.35.
    expect(estimate(2, null)).toMatchObject({ weekly: 44.95, weeks: 53, annual: 2382.35 });
    // 27.05 + 2 x 17.90 = 62.85; x 53 = 3,331.05.
    expect(estimate(3, null)).toMatchObject({ weekly: 62.85, weeks: 53, annual: 3331.05 });
  });

  it("uses the year's own rates and weeks", () => {
    // 2025/26: 26.05 + 17.25 = 43.30; 52 weeks: 2,251.60.
    expect(selectChildBenefit({ children: 2, higherIncome: null, taxYear: "2025/26" })).toEqual({
      taxYear: "2025/26",
      children: 2,
      weekly: 43.3,
      weeks: 52,
      annual: 2251.6,
      charge: null,
    });
  });

  it("charges half of it at £70,000 and leaves the rest", () => {
    // (70,000 - 60,000) / 200 = 50 steps, 50%. 2,382 x 50% = 1,191. 2,382.35 - 1,191 = 1,191.35.
    // 1,191 / 12 = 99.25.
    expect(estimate(2, 70_000)?.charge).toEqual({
      percent: 50,
      amount: 1191,
      monthly: 99.25,
      left: 1191.35,
    });
  });

  it("starts after £60,000 and one full step", () => {
    const none = { percent: 0, amount: 0, monthly: 0, left: 2382.35 };
    expect(estimate(2, 0)?.charge).toEqual(none);
    expect(estimate(2, 60_000)?.charge).toEqual(none);
    expect(estimate(2, 60_199)?.charge).toEqual(none);
    // 1% of 2,382 is 23.82, down to 23. 23 / 12 = 1.9166, 1.92. 2,382.35 - 23 = 2,359.35.
    expect(estimate(2, 60_200)?.charge).toEqual({
      percent: 1,
      amount: 23,
      monthly: 1.92,
      left: 2359.35,
    });
  });

  it("takes all of it from £80,000 and never more", () => {
    // 19,999 / 200 = 99.995, 99 steps. 2,382 x 99% = 2,358.18, down to 2,358.
    expect(estimate(2, 79_999)?.charge).toMatchObject({ percent: 99, amount: 2358 });
    // 100% of 2,382 (the whole pounds of 2,382.35) leaves the 35p. 2,382 / 12 = 198.50.
    const all = { percent: 100, amount: 2382, monthly: 198.5, left: 0.35 };
    expect(estimate(2, 80_000)?.charge).toEqual(all);
    expect(estimate(2, 250_000)?.charge).toEqual(all);
  });

  it("says the charge is not known without a usable income, never £0", () => {
    for (const income of [null, Number.NaN, Number.POSITIVE_INFINITY, -1]) {
      expect(estimate(2, income)?.charge, String(income)).toBeNull();
    }
  });

  it("gives nothing without children", () => {
    for (const children of [0, -1, 1.5, Number.NaN]) {
      expect(estimate(children, 70_000), String(children)).toBeNull();
    }
  });
});

describe("savedChildBenefitChildren", () => {
  it("reads a whole number from 1 and anything else as none", () => {
    expect(savedChildBenefitChildren(1)).toBe(1);
    expect(savedChildBenefitChildren(12)).toBe(12);
    for (const none of [null, undefined, 0, -2, 2.5]) {
      expect(savedChildBenefitChildren(none), String(none)).toBe(0);
    }
  });

  it("stops at the most the list offers", () => {
    expect(MAX_CHILD_BENEFIT_CHILDREN).toBe(12);
    expect(savedChildBenefitChildren(13)).toBe(12);
  });
});

describe("childBenefitRules", () => {
  it("gives the figures the explanation names", () => {
    // 60,000 + 100 steps of 200 = 80,000.
    expect(childBenefitRules(YEAR)).toEqual({
      eldestWeekly: 27.05,
      otherWeekly: 17.9,
      chargeStartsAbove: 60_000,
      chargeStep: 200,
      fullChargeFrom: 80_000,
    });
    // 2023/24 charged 1% per £100 over £50,000: all of it from 60,000.
    expect(childBenefitRules("2023/24")).toMatchObject({
      chargeStartsAbove: 50_000,
      chargeStep: 100,
      fullChargeFrom: 60_000,
    });
  });
});

const facts = (over: Partial<ProfileFacts> = {}): ProfileFacts => ({
  annualSalary: 70_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 0,
  isSalarySacrifice: false,
  ...over,
});

describe("childBenefitStartingIncome", () => {
  it("is the saved salary after pension contributions, in whole pounds", () => {
    expect(childBenefitStartingIncome(facts(), YEAR)).toBe(70_000);
    // 70,000 less 10% salary sacrifice, 7,000.
    expect(
      childBenefitStartingIncome(facts({ pensionPercent: 10, isSalarySacrifice: true }), YEAR),
    ).toBe(63_000);
    // 65,432 less 5%, 3,271.60, is 62,160.40: the pence go.
    expect(
      childBenefitStartingIncome(
        facts({ annualSalary: 65_432, pensionPercent: 5, isSalarySacrifice: true }),
        YEAR,
      ),
    ).toBe(62_160);
  });

  it("is null when the saved facts cannot give one", () => {
    expect(childBenefitStartingIncome(facts({ annualSalary: null }), YEAR)).toBeNull();
    expect(childBenefitStartingIncome(facts({ pensionPercent: null }), YEAR)).toBeNull();
    expect(
      childBenefitStartingIncome(
        facts({ employmentType: "self-employed", annualSalary: null }),
        YEAR,
      ),
    ).toBeNull();
  });

  it("is a self-employed person's saved income as it stands, and says pension is not off it", () => {
    const selfEmployed = facts({ employmentType: "self-employed", pensionPercent: null });
    expect(childBenefitStartingIncome(selfEmployed, YEAR)).toBe(70_000);
    expect(childBenefitIncomeLeavesOutPension(selfEmployed)).toBe(true);
    // An employed person's is worked out after their pension, and no income leaves nothing out.
    expect(childBenefitIncomeLeavesOutPension(facts())).toBe(false);
    expect(
      childBenefitIncomeLeavesOutPension(
        facts({ employmentType: "self-employed", annualSalary: null }),
      ),
    ).toBe(false);
  });

  it("is null for a Scottish taxpayer in a year whose Scottish rates are not published", () => {
    expect(childBenefitStartingIncome(facts(), "2027/28")).toBe(70_000);
    expect(childBenefitStartingIncome(facts({ taxRegion: "SCOTLAND" }), "2027/28")).toBeNull();
  });
});

/** The same income and children give the same charge wherever Flump shows it. */
describe("agrees with the pay rise calculator and the household rule", () => {
  it.each([
    [1, 60_200],
    [2, 70_000],
    [3, 79_999],
    [4, 95_000],
  ])("%i children on £%i", (children, income) => {
    const charge = estimate(children, income)?.charge?.amount;
    const tool = payRiseTool(
      {
        ...payRiseExampleValues(NOW),
        taxYear: YEAR,
        grossPay: income,
        childBenefit: true,
        children,
      },
      NOW,
    );
    expect(tool.delta.before.hicbc).toBe(charge);
    const couple = calculateCoupleHicbc(
      { adjustedNetIncome: { a: income, b: 30_000 }, claimant: "b", children },
      getUkTaxYearRules(YEAR),
    );
    expect(couple?.charge).toEqual({ a: charge, b: 0 });
  });

  it("starts from the income the household comparison compares", () => {
    const mine = facts({ annualSalary: 72_000, pensionPercent: 5, isSalarySacrifice: false });
    // 72,000 less a 5% net pay pension, 3,600, is 68,400: equal to a salary of 68,400.
    expect(childBenefitStartingIncome(mine, YEAR)).toBe(68_400);
    expect(
      compareHouseholdAdjustedNetIncome(mine, facts({ annualSalary: 68_400 }), { now: NOW })
        .higherIncome,
    ).toBe("equal");
  });
});
