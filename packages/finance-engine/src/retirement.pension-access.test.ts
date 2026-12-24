// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  combineHouseholdRetirement,
  householdRetirementMemberFromPlan,
} from "./household-retirement.js";
import { buildRetirementPlanInput } from "./retirement-input.js";
import type { BuildRetirementPlanInputArgs } from "./retirement-input.js";
import {
  pensionAccessNotes,
  selectRetirementPage,
  selectRetirementScenario,
} from "./retirement-page.js";
import type { RetirementScenarioValues } from "./retirement-page.js";
import { calculateRetirementPlan } from "./retirement.js";
import type { RetirementPlanInput } from "./retirement.js";
import { pensionAccessAgeForBirthYear, pensionAccessChangeNote } from "./uk-pension-access.js";

/**
 * The minimum age for taking a pension. Every expected figure was worked out by an independent
 * decider (fable-decider, 22 December 2026), not by the function under test:
 * docs/tax-sources/pension-access-age.md. Middle case, real rate r = 1.05 / 1.02 - 1.
 */
const early: RetirementPlanInput = {
  currentAge: 40,
  retirementAge: 50,
  planToAge: 90,
  pensionAccessAge: 57,
  accounts: [
    { id: "pen", type: "Pension", balanceGbp: 200_000 },
    { id: "isa", type: "ISA", balanceGbp: 80_000 },
  ],
  statePension: { statePensionAge: 67, annualForecastGbp: 12_547.6 },
  tax: { taxYear: "2026/27", region: "ENGLAND_NI_WALES" },
};
const yearAt = (plan: ReturnType<typeof calculateRetirementPlan>, age: number) => {
  const year = plan.yearlySchedule.find((y) => y.age === age);
  if (!year) {
    throw new Error(`No year at age ${age}`);
  }
  return {
    pension: year.pensionWithdrawalYearly.middle,
    gross: year.grossYearlyIncome.middle,
    tax: year.incomeTaxYearly?.middle,
    net: year.yearlyIncomeAfterTax?.middle,
  };
};

const rule = (age: number) => [
  `The usual minimum age for taking a personal or workplace pension is 55, rising to 57 on 6 April 2028. This estimate uses ${age}, from your birth year, and assumes nothing is paid into pensions after you retire.`,
  "Some people can take theirs earlier. Examples are a protected pension age, ill health, and some police, fire and armed forces schemes.",
];

describe("the usual minimum pension age", () => {
  it.each([
    [1960, 55],
    [1971, 55], // 57 in 2028, the year the age rises
    [1972, 57],
    [1990, 57],
  ])("born %i: pensions are counted from %i", (birthYear, age) => {
    expect(pensionAccessAgeForBirthYear(birthYear)).toBe(age);
  });

  it.each([
    [1970, null],
    [1971, "gapBefore57"],
    [1972, "windowAt55"],
    [1973, "windowAt55"],
    [1974, null],
  ])("born %i: the note about the change is %s", (birthYear, note) => {
    expect(pensionAccessChangeNote(birthYear)).toBe(note);
  });

  it("states the rule, the age used and the exceptions, with a note for the years around the change", () => {
    expect(pensionAccessNotes(57, 1990)).toEqual(rule(57));
    expect(pensionAccessNotes(57, null)).toEqual(rule(57));
    expect(pensionAccessNotes(55, 1971)).toEqual([
      ...rule(55),
      "If you are 56 on 6 April 2028, the rules may stop you taking a pension until your 57th birthday. This estimate does not show that gap.",
    ]);
    expect(pensionAccessNotes(57, 1973)).toEqual([
      ...rule(57),
      "You may be able to take a pension between your 55th birthday and the change on 6 April 2028. This estimate leaves that out.",
    ]);
  });
});

describe("retiring before pensions can be taken", () => {
  const plan = calculateRetirementPlan(early);

  it("draws no pension money until the minimum age, then the grown pot evenly", () => {
    // ISA: 80,000 x (1+r)^10 = 106,900.88, over 40 years = 4,580.91 a year.
    expect(yearAt(plan, 50)).toEqual({ pension: 0, gross: 4580.91, tax: 0, net: 4580.91 });
    expect(yearAt(plan, 56)).toEqual({ pension: 0, gross: 4580.91, tax: 0, net: 4580.91 });
    // Pension: 200,000 x (1+r)^17 = 327,374.74, over 33 years = 15,636.06. 75% is 11,727.04,
    // under the 12,570 allowance, so no tax.
    expect(yearAt(plan, 57)).toEqual({
      pension: 15_636.06,
      gross: 20_216.97,
      tax: 0,
      net: 20_216.97,
    });
    // (11,727.04 + 12,547.60 - 12,570) x 20% = 2,340.93.
    expect(yearAt(plan, 67)).toEqual({
      pension: 15_636.06,
      gross: 32_764.57,
      tax: 2340.93,
      net: 30_423.64,
    });
  });

  it("states the first year, the year pensions join and State Pension age apart", () => {
    expect(plan.pensionAccess).toEqual({
      minimumAge: 57,
      startAge: 57,
      startsLater: true,
      insidePlan: true,
    });
    expect(plan.estimatedYearlyIncomeAfterTaxGbp?.middle).toBe(4580.91);
    expect(plan.estimatedYearlyIncomeFromPensionAccessAgeGbp?.middle).toBe(20_216.97);
    expect(plan.estimatedYearlyIncomeFromPensionAccessAgeAfterTaxGbp?.middle).toBe(20_216.97);
    expect(plan.estimatedYearlyIncomeFromStatePensionAgeAfterTaxGbp?.middle).toBe(30_423.64);
    expect(plan.differenceFromPensionAccessAgeYearly).toBeNull();
  });

  it("compares each period with the target", () => {
    const { differenceYearly, differenceFromPensionAccessAgeYearlyAfterTax } =
      calculateRetirementPlan({ ...early, target: 20_000 });
    // 4,580.91 - 20,000 and 20,216.97 - 20,000.
    expect(differenceYearly?.middle).toBe(-15_419.09);
    expect(differenceFromPensionAccessAgeYearlyAfterTax?.middle).toBe(216.97);
  });

  it("takes the tax-free lump sum when pensions can be taken, from the grown pot", () => {
    const lump = calculateRetirementPlan({
      ...early,
      tax: { ...early.tax, withdrawalMethod: "lumpSum" },
    });
    // 25% x 327,374.74 = 81,843.685; the rest, 75% of 15,636.06, is 11,727.04 a year.
    expect(lump.tax.taxFreeLumpSumGbp?.middle).toBeCloseTo(81_843.69, 1);
    expect(lump.annualPensionWithdrawalGbp.middle).toBeCloseTo(11_727.04, 1);
    expect(yearAt(lump, 56).pension).toBe(0);
  });

  it("shows income by source from the first year pensions count when no State Pension is given", () => {
    const { incomeAfterTaxBySource } = calculateRetirementPlan({ ...early, statePension: null });
    expect(incomeAfterTaxBySource?.age).toBe(57);
    expect(incomeAfterTaxBySource?.pensionsGbp.middle).toBe(15_636.06);
  });

  it("uses 57 when no minimum age is passed", () => {
    const { pensionAccessAge: _left, ...without } = early;
    expect(calculateRetirementPlan(without)).toEqual(plan);
  });

  it("refuses a minimum age that is not a whole number", () => {
    expect(() => calculateRetirementPlan({ ...early, pensionAccessAge: 56.5 })).toThrow(
      "pensionAccessAge must be a non-negative integer.",
    );
    expect(() => calculateRetirementPlan({ ...early, pensionAccessAge: -1 })).toThrow(RangeError);
  });
});

describe("no gap", () => {
  it("leaves a plan that starts at the minimum age as it was", () => {
    const plan = calculateRetirementPlan({ ...early, retirementAge: 57 });
    // ISA 130,949.89 over 33 years = 6,254.43; 6,254.43 + 15,636.06 = 21,890.49.
    expect(yearAt(plan, 57).net).toBe(21_890.49);
    expect(yearAt(plan, 67).net).toBe(32_097.16);
    expect(plan.pensionAccess.startsLater).toBe(false);
    expect(plan.estimatedYearlyIncomeFromPensionAccessAgeGbp).toBeNull();
  });

  it("draws a pension from 55 for someone born in 1971", () => {
    const built = buildRetirementPlanInput({
      plan: { retirementAge: 55, planToAge: 85 },
      birthYear: 1971,
      now: new Date("2026-12-22T12:00:00Z"),
      accounts: [{ id: "pen", type: "Pension", balance: 300_000 }],
      taxRegion: "ENGLAND",
    });
    if (!built.ok) {
      throw new Error("The plan is complete");
    }
    expect(built.input.pensionAccessAge).toBe(55);
    // 300,000 over 30 years = 15,189.63; 75% is 11,392.22, under the allowance.
    expect(yearAt(calculateRetirementPlan(built.input), 55)).toEqual({
      pension: 15_189.63,
      gross: 15_189.63,
      tax: 0,
      net: 15_189.63,
    });
  });
});

describe("a plan that ends before pensions can be taken", () => {
  const plan = calculateRetirementPlan({
    ...early,
    planToAge: 57,
    tax: { ...early.tax, withdrawalMethod: "lumpSum" },
  });
  it("holds no pension income, no lump sum and no later figure", () => {
    expect(plan.pensionAccess.insidePlan).toBe(false);
    expect(plan.annualPensionWithdrawalGbp.middle).toBe(0);
    expect(plan.tax.taxFreeLumpSumGbp?.middle).toBe(0);
    expect(plan.estimatedYearlyIncomeFromPensionAccessAgeGbp).toBeNull();
    expect(plan.yearlySchedule.every((y) => y.pensionWithdrawalYearly.higher === 0)).toBe(true);
  });
});

const now = new Date("2026-12-22T12:00:00Z");
const formatPounds = (n: number) => `£${n.toLocaleString("en-GB")}`;
const args = (over: Partial<BuildRetirementPlanInputArgs["plan"]> = {}) =>
  ({
    plan: {
      retirementAge: 50,
      planToAge: 90,
      statePensionAge: 67,
      statePensionAnnualForecastGbp: 12_547.6,
      ...over,
    },
    birthYear: 1986,
    now,
    accounts: [
      { id: "pen", type: "Pension", balance: 200_000 },
      { id: "isa", type: "ISA", balance: 80_000 },
    ],
    taxRegion: "ENGLAND",
  }) satisfies BuildRetirementPlanInputArgs;
const pageOf = (planArgs: BuildRetirementPlanInputArgs) =>
  selectRetirementPage({ planArgs, accountDetails: [], formatPounds });
const scenarioOf = (
  planArgs: BuildRetirementPlanInputArgs,
  values: Partial<RetirementScenarioValues> = {},
  isModified = false,
) => {
  const page = pageOf(planArgs);
  return selectRetirementScenario({
    page,
    planArgs,
    values: { ...page.scenarioSeed, ...values },
    isModified,
    contributionEdited: false,
    now,
    formatPounds,
  });
};

describe("the page's words", () => {
  it("says when pensions join and the estimate from then", () => {
    const page = pageOf(args());
    expect(page.hero.value).toBe("~£4,580");
    expect(page.pensionAccessLine).toBe(
      "Pensions are counted from age 57, the usual minimum age for taking them. Before then, this estimate counts your other savings and investments only. Estimate from age 57: ~£20,200 a year.",
    );
  });

  it("gives the later figure and difference in the what-if, and names the years", () => {
    const view = scenarioOf(args({ target: { kind: "typed", yearlyAmount: 20_000 } }));
    expect(view.pensionRow).toEqual({
      label: "From age 57, with pensions",
      value: "~£20,200 a year",
    });
    expect(view.row?.label).toBe("From State Pension age (67)");
    // The tax at 57 is the hand-worked figure in the schedule test above.
    expect(view.note).toBe(
      "Your target: £20,000 a year. Difference: ~£15,420 a year below your target. Difference from age 57: ~£200 a year above your target. Pensions are counted from age 57. Estimated income tax: £0 a year at age 50 and £0 a year at age 57.",
    );
    expect(view.drawer?.caseIncomeHeading).toBe("Yearly income after tax from age 50");
    expect(view.drawer?.pensionAccessNotes[0]).toContain("This estimate uses 57");
  });

  it("takes each difference from the figures shown, and gives none inside their rounding", () => {
    for (const [yearlyAmount, words] of [
      [4570, "~£10 a year above your target"],
      [4574, "~£6 a year above your target"],
      [4575, "too small to show once rounded"],
      [4580, "too small to show once rounded"],
      [4585, "too small to show once rounded"],
      [4586, "~£6 a year below your target"],
      [3456, "~£1,124 a year above your target"],
    ] as const) {
      const view = scenarioOf(args({ target: { kind: "typed", yearlyAmount } }));
      expect(view.resultFigure).toBe("~£4,580");
      expect(view.note).toContain(` Difference: ${words}.`);
    }
  });

  it("compares the later age with the change in spending that applies from it", () => {
    const planArgs = {
      ...args({
        target: { kind: "typed", yearlyAmount: 20_000 },
        spendingSteps: [{ fromAge: 57, yearlyAmount: 12_345 }],
      }),
      countSpendingSteps: true,
    };
    const view = scenarioOf(planArgs);
    const shown = Number(view.pensionRow?.value.replaceAll(/\D/g, ""));
    expect(shown).toBeGreaterThan(12_345);
    expect(view.note).toContain(
      ` Difference at age 57: ~£${(shown - 12_345).toLocaleString("en-GB")} a year above your target.`,
    );
  });

  it("dates the lump sum to when pensions join", () => {
    const view = scenarioOf(args(), { withdrawalMethod: "lumpSum" });
    expect(view.note).toContain("Tax-free lump sum at age 57: ~£81,800.");
    expect(view.drawer?.incomeTaxNotes[1]).toContain("takes a tax-free lump sum at age 57: 25%");
  });

  it("gives the before-tax figure from then when income tax is refused", () => {
    // Scottish rates for 2027/28 are not published, so nothing is taxed: 20,216.97 of pots.
    const refused = { ...args(), taxRegion: "SCOTLAND", now: new Date("2027-06-15T12:00:00Z") };
    // A year later than the case above (born 1987, so 40 again), with the same pots.
    const page = pageOf({ ...refused, birthYear: 1987 });
    expect(page.refusalLine).not.toBeNull();
    expect(page.pensionAccessLine).toContain("Estimate from age 57: ~£20,200 a year.");
    expect(page.strip?.[1].subtext).toBe(
      "A year from age 57 before tax, if investments grow 5% a year",
    );
  });

  it("says a plan that ends first includes no pension income", () => {
    expect(pageOf(args({ planToAge: 56 })).pensionAccessLine).toBe(
      "This plan ends before age 57, the usual minimum age for taking a pension, so it includes no pension income.",
    );
  });

  it("says nothing of a lump sum the plan ends before", () => {
    const view = scenarioOf(args({ planToAge: 56 }), { withdrawalMethod: "lumpSum" });
    expect(view.note).toContain("so it includes no pension income.");
    expect(view.note).not.toContain("lump sum");
    expect(view.drawer?.incomeTaxNotes).toHaveLength(2);
    expect(view.drawer?.incomeTaxNotes.join(" ")).not.toContain("lump sum");
  });

  it("says what extra pension money changes when it changes only the later income", () => {
    const view = scenarioOf(args(), { extraMonthly: 1000 }, true);
    expect(view.note).not.toContain("Change from your saved plan:");
    expect(view.note).toMatch(/ Change from your saved plan from age 57: ~£[\d,]+ a year more\./);
    // Another retirement age moves both figures.
    const later = scenarioOf(args(), { retirementAge: 52 }, true);
    expect(later.note).toMatch(
      / Change from your saved plan: .* Change from your saved plan from age 57: /,
    );
    expect(scenarioOf(args()).note).not.toContain("Change");
  });

  it("shows £0 as a fact, not an estimate, when only a pension is saved", () => {
    const pensionOnly = { ...args(), accounts: [{ id: "pen", type: "Pension", balance: 200_000 }] };
    expect(pageOf(pensionOnly).hero.value).toBe("£0");
  });

  it("says nothing without a gap or without a pension", () => {
    expect(pageOf(args({ retirementAge: 57 })).pensionAccessLine).toBeNull();
    const noPension = { ...args(), accounts: [{ id: "isa", type: "ISA", balance: 80_000 }] };
    expect(pageOf(noPension).pensionAccessLine).toBeNull();
    expect(scenarioOf(noPension).pensionRow).toBeUndefined();
    expect(scenarioOf(noPension, { withdrawalMethod: "lumpSum" }).note).toContain(
      "Tax-free lump sum at age 50: £0.",
    );
  });
});

const other = (currentAge: number, retirementAge: number) =>
  householdRetirementMemberFromPlan(
    "other",
    calculateRetirementPlan({
      currentAge,
      retirementAge,
      planToAge: 95,
      accounts: [],
      tax: early.tax,
    }),
  );

describe("two people", () => {
  const you = householdRetirementMemberFromPlan("you", calculateRetirementPlan(early));
  const yours = (o: ReturnType<typeof other>) =>
    combineHouseholdRetirement([you, o], null).members[0]?.yearlyIncomeAfterTaxGbp?.middle;

  it("uses the income in force when both have retired", () => {
    // The other retires in 15 years (you are 55), 17 years (57) and 27 years (67).
    expect(yours(other(45, 60))).toBe(4580.91);
    expect(yours(other(45, 62))).toBe(20_216.97);
    expect(yours(other(45, 72))).toBe(30_423.64);
  });
});
