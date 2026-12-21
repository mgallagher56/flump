import { describe, expect, it } from "vite-plus/test";
import {
  compareHouseholdAdjustedNetIncome,
  householdIncomeComparisonTaxYear,
} from "./household-income-comparison.js";
import type { ProfileFacts } from "./picture/input.js";
import {
  calculateChildBenefitAnnual,
  calculateHicbc,
  coupleHicbcLiableIsViewer,
} from "./uk-hicbc.js";
import { getUkTaxYearRules } from "./uk-tax-year.js";

/** 21 December 2026, inside the 2026/27 tax year. */
const NOW = new Date("2026-12-21T12:00:00Z");
const RULES = getUkTaxYearRules("2026/27");

/** An employed person in England with no pension unless given, every fact the scenario needs. */
const facts = (over: Partial<ProfileFacts> = {}): ProfileFacts => ({
  annualSalary: 50_000,
  employmentType: "employed",
  taxRegion: "ENGLAND",
  studentLoanPlans: [],
  pensionPercent: 0,
  isSalarySacrifice: false,
  ...over,
});
const salary = (annualSalary: number, over: Partial<ProfileFacts> = {}) =>
  facts({ annualSalary, ...over });

const compare = (viewer: ProfileFacts, other: ProfileFacts) =>
  compareHouseholdAdjustedNetIncome(viewer, other, { now: NOW }).higherIncome;

/** The charge on the viewer's own income when it falls on them, 0 when it does not. */
const viewerCharge = (viewerAdjustedNetIncome: number, liable: boolean, children: number): number =>
  liable
    ? calculateHicbc(viewerAdjustedNetIncome, calculateChildBenefitAnnual(children, RULES), RULES)
        .charge
    : 0;

describe("compareHouseholdAdjustedNetIncome (E34 C6)", () => {
  it("names the higher income from the viewer's side", () => {
    // No pension: adjusted net income is the salary. 80,000 > 60,000.
    expect(compare(salary(80_000), salary(60_000))).toBe("you");
    expect(compare(salary(60_000), salary(80_000))).toBe("other");
  });

  it("says equal only when the incomes are the same, and decides on one pound", () => {
    expect(compare(salary(65_000), salary(65_000))).toBe("equal");
    // 65,001 exceeds 65,000 by one pound.
    expect(compare(salary(65_001), salary(65_000))).toBe("you");
    expect(compare(salary(65_000), salary(65_001))).toBe("other");
  });

  it("compares adjusted net income, so salary sacrifice counts and a net pay pension counts", () => {
    // Viewer 75,000 with 10% salary sacrifice: 75,000 - 7,500 = 67,500. Other 70,000, no pension.
    // Gross says the viewer is higher; adjusted net income says the other member is.
    expect(
      compare(salary(75_000, { pensionPercent: 10, isSalarySacrifice: true }), salary(70_000)),
    ).toBe("other");
    // Viewer 72,000 with a 5% net pay pension: 72,000 - 3,600 = 68,400 < 70,000.
    expect(
      compare(salary(72_000, { pensionPercent: 5, isSalarySacrifice: false }), salary(70_000)),
    ).toBe("other");
  });

  it("gives no answer when either member lacks a usable saved salary", () => {
    expect(compare(salary(70_000), facts({ annualSalary: null }))).toBeNull();
    expect(compare(facts({ annualSalary: null }), salary(70_000))).toBeNull();
    expect(compare(salary(70_000), facts({ annualSalary: 0 }))).toBeNull();
    // The core works out PAYE pay only; a self-employed member gives no answer.
    expect(compare(salary(70_000), salary(80_000, { employmentType: "self-employed" }))).toBeNull();
    // An unanswered pension question is not taken as no pension.
    expect(compare(salary(70_000), salary(80_000, { pensionPercent: null }))).toBeNull();
    expect(compare(salary(70_000), salary(80_000, { isSalarySacrifice: null }))).toBeNull();
  });

  it("works the incomes out at the rates year of today", () => {
    expect(compareHouseholdAdjustedNetIncome(salary(1), salary(2), { now: NOW }).taxYear).toBe(
      "2026/27",
    );
    expect(
      compareHouseholdAdjustedNetIncome(facts({ annualSalary: null }), salary(2), { now: NOW })
        .taxYear,
    ).toBe("2026/27");
  });
});

describe("householdIncomeComparisonTaxYear (E34 C6)", () => {
  it("names the tax year an answer was worked out in, turning on 6 April", () => {
    // The UK tax year runs 6 April to 5 April: 5 April 2026 is the last day of 2025/26.
    expect(householdIncomeComparisonTaxYear(new Date("2026-04-05T12:00:00Z"))).toBe("2025/26");
    expect(householdIncomeComparisonTaxYear(new Date("2026-04-06T12:00:00Z"))).toBe("2026/27");
    expect(householdIncomeComparisonTaxYear(NOW)).toBe("2026/27");
  });
});

/**
 * The six cases proposed as 2026/27 vectors for a Fable decider to sign (plan
 * docs/audit/plans/E34-C4-C6-plan.md, "Child Benefit charge for two"). The viewer is partner A.
 * Each expected charge is the charge on A, worked by hand. 2026/27 Child Benefit (GOV.UK rates):
 * eldest 27.05 a week, each other child 17.90, for the 53 Mondays from 6 April 2026 to 5 April
 * 2027 (ITEPA 2003 s.681H(3)). One child: 27.05 x 53 = 1,433.65, rounded down to 1,433. Two
 * children: 44.95 x 53 = 2,382.35, rounded down to 2,382 (s.681C(3)). Charge: 1% per full 200 of
 * adjusted net income over 60,000, capped at 100%, rounded down to whole pounds.
 */
describe("proposed hicbcCoupleSalary cases (E34 C6, hand-worked, awaiting sign-off)", () => {
  it("tie, viewer claims: the charge falls on the viewer", () => {
    // A 70,000, B 70,000, no pensions: equal. A claims, so A is liable (s.681B condition A).
    // floor((70,000 - 60,000) / 200) = 50%; 1,433 x 50% = 716.5, rounded down to 716.
    const higher = compare(salary(70_000), salary(70_000));
    expect(higher).toBe("equal");
    const liable = coupleHicbcLiableIsViewer("equal", true);
    expect(liable).toBe(true);
    expect(viewerCharge(70_000, liable, 1)).toBe(716);
  });

  it("tie, the other member claims: the charge is not on the viewer", () => {
    // Equal at 70,000 and B claims: B is liable, A owes 0.
    expect(compare(salary(70_000), salary(70_000))).toBe("equal");
    const liable = coupleHicbcLiableIsViewer("equal", false);
    expect(liable).toBe(false);
    expect(viewerCharge(70_000, liable, 1)).toBe(0);
  });

  it("one pound apart: the higher earner is liable even though the viewer claims", () => {
    // A 70,000 claims; B 70,001 exceeds A's income, so B is liable (condition B) and A owes 0.
    const higher = compare(salary(70_000), salary(70_001));
    expect(higher).toBe("other");
    expect(viewerCharge(70_000, coupleHicbcLiableIsViewer("other", true), 1)).toBe(0);
  });

  it("both under 60,000: the viewer is higher but nobody is charged", () => {
    // A 59,000 is higher than B 45,000, so A is liable, but 59,000 is not over 60,000: 0%.
    const higher = compare(salary(59_000), salary(45_000));
    expect(higher).toBe("you");
    expect(viewerCharge(59_000, coupleHicbcLiableIsViewer("you", false), 2)).toBe(0);
  });

  it("salary sacrifice reorders the two: gross is higher, adjusted net income is lower", () => {
    // A 75,000 with 10% salary sacrifice: 75,000 - 7,500 = 67,500. B 70,000, no pension. A claims.
    // B exceeds A, so B is liable and A owes 0. Comparing gross pay instead would make A liable
    // for floor((67,500 - 60,000) / 200) = 37% of 1,433 = 530.21 -> 530, which is wrong.
    const higher = compare(
      salary(75_000, { pensionPercent: 10, isSalarySacrifice: true }),
      salary(70_000),
    );
    expect(higher).toBe("other");
    expect(viewerCharge(67_500, coupleHicbcLiableIsViewer("other", true), 1)).toBe(0);
  });

  it("a Scottish member: the region does not change adjusted net income", () => {
    // A in Scotland, 80,000 with a 5% net pay pension: 80,000 - 4,000 = 76,000. B in England,
    // 75,000, no pension. A is higher, so A is liable though B claims.
    // floor((76,000 - 60,000) / 200) = 80%; 2,382 x 80% = 1,905.6, rounded down to 1,905.
    const higher = compare(
      salary(80_000, { taxRegion: "SCOTLAND", pensionPercent: 5, isSalarySacrifice: false }),
      salary(75_000),
    );
    expect(higher).toBe("you");
    expect(viewerCharge(76_000, coupleHicbcLiableIsViewer("you", false), 2)).toBe(1905);
  });
});
