// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  combineHouseholdRetirement,
  householdRetirementMemberFromPlan,
} from "./household-retirement.js";
import { calculateRetirementPlan } from "./retirement.js";
import type { RetirementPlanInput, RetirementPotAccountInput } from "./retirement.js";

/**
 * Lifetime ISA rules in the retirement estimate. Rules, figures and words signed by fable-decider,
 * 23 December 2026 (`docs/tax-sources/lifetime-isa.md`).
 */
const lifetimeIsa = (
  balanceGbp: number,
  monthlyContributionGbp: number,
  interestRatePct: number,
): RetirementPotAccountInput => ({
  type: "Saving",
  accountSubtype: "lifetime_isa",
  balanceGbp,
  monthlyContributionGbp,
  interestRatePct,
});

const planOf = (
  [currentAge, retirementAge, planToAge]: [number, number, number],
  accounts: Array<RetirementPotAccountInput>,
  rest: Partial<RetirementPlanInput> = {},
) =>
  calculateRetirementPlan({
    currentAge,
    retirementAge,
    planToAge,
    pensionAccessAge: 57,
    accounts,
    countLifetimeIsaBonus: true,
    ...rest,
  });

const incomeAt = (plan: ReturnType<typeof planOf>, age: number) =>
  plan.yearlySchedule.find((year) => year.age === age)?.potDrawdownYearly.middle;

const countedAt65 = (age: number, ...accounts: Array<RetirementPotAccountInput>) =>
  planOf([age, 65, 90], accounts).lifetimeIsa;

const signed: Array<{
  name: string;
  ages: [number, number, number];
  accounts: Array<RetirementPotAccountInput>;
  pot: number;
  withBonus: number;
  without: number;
}> = [
  // 20,000 + 10 years x 2,400 + 6,000 bonus = 50,000, over the 30 years from 60.
  {
    name: "A",
    ages: [40, 55, 90],
    accounts: [lifetimeIsa(20_000, 200, 2)],
    pot: 50_000,
    withBonus: 1666.67,
    without: 1466.67,
  },
  {
    name: "B",
    ages: [40, 65, 90],
    accounts: [lifetimeIsa(20_000, 200, 2)],
    pot: 50_000,
    withBonus: 2000,
    without: 1760,
  },
  // £4,800 a year entered: £4,000 counted.
  {
    name: "C",
    ages: [40, 65, 90],
    accounts: [lifetimeIsa(20_000, 400, 2)],
    pot: 70_000,
    withBonus: 2800,
    without: 2400,
  },
  {
    name: "D",
    ages: [52, 62, 92],
    accounts: [lifetimeIsa(30_000, 200, 2)],
    pot: 30_000,
    withBonus: 1000,
    without: 1000,
  },
  {
    name: "E",
    ages: [40, 55, 90],
    accounts: [lifetimeIsa(20_000, 200, 4)],
    pot: 63_219.78,
    withBonus: 3093.82,
    without: 2736.99,
  },
  // Two accounts share one limit: £200 and £133.33 a month counted.
  {
    name: "H",
    ages: [40, 65, 90],
    accounts: [lifetimeIsa(10_000, 300, 2), lifetimeIsa(5000, 200, 4)],
    pot: 77_638.27,
    withBonus: 3518.98,
    without: 2978.03,
  },
  // Retiring before 50: paid into for 15 years.
  {
    name: "I",
    ages: [30, 45, 90],
    accounts: [lifetimeIsa(10_000, 200, 4)],
    pot: 65_578.09,
    withBonus: 3897.02,
    without: 3276.65,
  },
  {
    name: "J",
    ages: [50, 65, 90],
    accounts: [lifetimeIsa(30_000, 200, 2)],
    pot: 30_000,
    withBonus: 1200,
    without: 1200,
  },
  {
    name: "K",
    ages: [49, 65, 90],
    accounts: [lifetimeIsa(30_000, 200, 2)],
    pot: 33_000,
    withBonus: 1320,
    without: 1296,
  },
  {
    name: "L",
    ages: [40, 65, 90],
    accounts: [lifetimeIsa(20_000, 4000 / 12, 2)],
    pot: 70_000,
    withBonus: 2800,
    without: 2400,
  },
];

describe("Lifetime ISA in the retirement estimate", () => {
  it.each(signed)("signed case $name", ({ ages, accounts, pot, withBonus, without }) => {
    const plan = planOf(ages, accounts);
    const [, retirementAge, planToAge] = ages;
    const startAge = Math.max(60, retirementAge);
    expect(plan.projectedPotAtRetirementGbp.middle).toBe(pot);
    expect(plan.lifetimeIsa).toMatchObject({ startAge, insidePlan: true, bonusCounted: true });
    expect(plan.lifetimeIsa?.yearlyIncomeGbp).toBe(withBonus);
    expect(incomeAt(plan, startAge)).toBe(withBonus);
    expect(incomeAt(plan, planToAge - 1)).toBe(withBonus);
    if (retirementAge < 60) {
      expect(incomeAt(plan, retirementAge)).toBe(0);
      expect(incomeAt(plan, 59)).toBe(0);
    }
    const noBonus = planOf(ages, accounts, { countLifetimeIsaBonus: false });
    expect(noBonus.lifetimeIsa?.yearlyIncomeGbp).toBe(without);
    // Left out, the bonus is not counted.
    expect(planOf(ages, accounts, { countLifetimeIsaBonus: undefined })).toEqual(noBonus);
  });

  it("signed case F: beside a pension, with spending that changes at 75", () => {
    const accounts: Array<RetirementPotAccountInput> = [
      lifetimeIsa(20_000, 200, 4),
      { type: "Pension", balanceGbp: 100_000, monthlyContributionGbp: 300 },
    ];
    const spending: Partial<RetirementPlanInput> = {
      target: 20_000,
      spendingSteps: [{ fromAge: 75, yearlyAmount: 15_000 }],
    };
    const byAge = (plan: ReturnType<typeof planOf>) =>
      [55, 56, 57, 59, 60, 74, 75, 89].map((age) => incomeAt(plan, age));
    expect(byAge(planOf([40, 55, 90], accounts, spending))).toEqual([
      0, 0, 12_280.88, 12_280.88, 15_745.1, 15_745.1, 11_808.83, 11_808.83,
    ]);
    expect(
      byAge(planOf([40, 55, 90], accounts, { ...spending, countLifetimeIsaBonus: false })),
    ).toEqual([0, 0, 12_280.88, 12_280.88, 15_345.56, 15_345.56, 11_509.17, 11_509.17]);
    const even = planOf([40, 55, 90], accounts);
    expect(incomeAt(even, 57)).toBe(11_237.54);
    expect(even.lifetimeIsa?.yearlyIncomeGbp).toBe(3093.82);
    // The pension joins at 57, so the ISA figure for that year holds no Lifetime ISA money yet.
    expect(even.annualOtherPotIncomeGbp.middle).toBe(0);
  });

  it.each([60, 58])("signed case G: no income from it in a plan to %i", (planToAge) => {
    const plan = planOf([40, 55, planToAge], [lifetimeIsa(20_000, 200, 2)]);
    expect(plan.lifetimeIsa).toMatchObject({ startAge: 60, insidePlan: false, yearlyIncomeGbp: 0 });
    expect(plan.yearlySchedule.every((year) => year.potDrawdownYearly.middle === 0)).toBe(true);
  });

  it("says what is entered and what is counted", () => {
    expect(countedAt65(40, lifetimeIsa(0, 400, 2))).toMatchObject({
      enteredYearlyGbp: 4800,
      countedYearlyGbp: 4000,
      paymentsEndAtAgeLimit: true,
    });
    expect(countedAt65(40, lifetimeIsa(0, 333.33, 2))).toMatchObject({
      enteredYearlyGbp: 3999.96,
      countedYearlyGbp: 3999.96,
    });
    expect(countedAt65(52, lifetimeIsa(0, 400, 2))).toMatchObject({ countedYearlyGbp: 0 });
  });

  it("leaves out one the user does not count, and is null without one", () => {
    const left = { ...lifetimeIsa(20_000, 200, 2), countsTowardsRetirement: false };
    const cash = { type: "Saving", accountSubtype: "cash_isa", balanceGbp: 35_000 };
    const plan = planOf([40, 55, 90], [left, cash]);
    expect(plan.lifetimeIsa).toBeNull();
    // A cash ISA is still drawn from the retirement age: 35,000 at 0% less 2% inflation.
    expect(incomeAt(plan, 55)).toBeGreaterThan(0);
  });

  it("joins a household figure once it has started", () => {
    const you = householdRetirementMemberFromPlan(
      "you",
      planOf([40, 55, 90], [lifetimeIsa(20_000, 200, 2)]),
    );
    const other = (retirementAge: number) =>
      householdRetirementMemberFromPlan("other", planOf([40, retirementAge, 90], []));
    const yours = (retirementAge: number) =>
      combineHouseholdRetirement([you, other(retirementAge)], null).members[0]
        ?.yearlyIncomeAfterTaxGbp?.middle;
    expect(yours(59)).toBe(0);
    expect(yours(60)).toBe(1666.67);
  });
});
