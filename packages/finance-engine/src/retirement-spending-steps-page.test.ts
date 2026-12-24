import { describe, expect, it } from "vite-plus/test";
import type { RetirementSavedPlanInput } from "./retirement-input.js";
import {
  RETIREMENT_SPENDING_STEPS_MAX,
  retirementArgsFromSaved,
  retirementPlanFormSeed,
  retirementPlanSaveBody,
  selectRetirementPage,
  selectRetirementScenario,
  withSpendingStepAdded,
} from "./retirement-page.js";
import type {
  RetirementPeriod,
  RetirementPlanForm,
  RetirementScenarioValues,
} from "./retirement-page.js";

/**
 * The page's words for spending that changes with age. The figures are signed case 1's: £470,400
 * with no growth over 20 years pays £27,300 a year to age 74 and £21,000 from 75.
 */
const NOW = new Date("2026-11-17T12:00:00Z");
const pounds = (n: number) => `£${n.toLocaleString("en-GB")}`;
const STEP = { fromAge: 75, yearlyAmount: 20_000 };
const PLAN: RetirementSavedPlanInput = {
  retirementAge: 67,
  planToAge: 87,
  target: { kind: "typed", yearlyAmount: 26_000 },
  growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 },
  inflationRate: 0.02,
  spendingSteps: [STEP],
};

const argsOf = (plan: Partial<RetirementSavedPlanInput> = {}, counted = true) => ({
  ...retirementArgsFromSaved(
    {
      userProfile: { birthYear: 1959, housingStatus: "own_outright" },
      accounts: [{ id: "isa", name: "ISA", type: "ISA", balance: 470_400 }],
      budgetEntries: [],
      retirementPlan: { ...PLAN, ...plan },
    },
    NOW,
  ),
  countSpendingSteps: counted,
});

const pageOf = (planArgs = argsOf(), period: RetirementPeriod = "year") =>
  selectRetirementPage({ planArgs, accountDetails: [], formatPounds: pounds, period });

const scenarioOf = (planArgs = argsOf(), change: Partial<RetirementScenarioValues> = {}) => {
  const page = pageOf(planArgs);
  return selectRetirementScenario({
    page,
    planArgs,
    values: { ...page.scenarioSeed, ...change },
    isModified: true,
    contributionEdited: false,
    now: NOW,
    formatPounds: pounds,
  });
};

const NOTE =
  "Your spending changes with age. This estimate takes money from your savings and pensions in line with it, over the years each one is used. The State Pension does not change with your spending.";

/**
 * Food at £500 a month is £6,000 a year, and rent at £1,000 a month adds £12,000. The person's
 * own £20,000 from 67 replaces that £18,000, so nothing has added the rent to it.
 */
const renting = (fromAge: number) => ({
  ...argsOf({
    target: { kind: "budget", lineSettings: [] },
    spendingSteps: [{ fromAge, yearlyAmount: 20_000 }],
  }),
  housingStatus: "renting" as const,
  monthlyHousingCostGbp: 1000,
  budgetEntries: [
    {
      id: "food",
      name: "Food",
      category: "essentials",
      amount: 500,
      frequency: "monthly" as const,
      isIncome: false,
      isEssential: true,
    },
  ],
});

describe("the page with spending that changes with age", () => {
  it("asks for housing in a typed figure that takes a budget target's place from the start", () => {
    expect(pageOf(renting(67)).hero.subline).toBe(
      "Your housing costs are not taken off, so count them in your target of £20,000 a year.",
    );
    expect(pageOf(renting(75)).hero.subline).toBe(
      "Your housing costs are not taken off. Your target of £18,000 a year includes them.",
    );
    // Switched off, the change is not read.
    expect(pageOf({ ...renting(67), countSpendingSteps: false }).hero.subline).toBe(
      "Your housing costs are not taken off. Your target of £18,000 a year includes them.",
    );
  });

  it("shows the first year, then a line for each change with its own target", () => {
    const page = pageOf();
    expect(page.hero.label).toBe("Estimated yearly income at age 67");
    expect(page.hero.value).toBe("~£27,300");
    expect(page.hero.subline).toBe("Your target: £26,000 a year.");
    expect(page.spendingLines).toEqual([
      "At age 75: estimate ~£21,000 a year. Your target from age 75: £20,000 a year. Difference at age 75: ~£1,000 a year above your target.",
      NOTE,
    ]);
    expect(page.strip?.[2]).toMatchObject({
      value: "~£27,300",
      subtext: "A year at age 67, if investments grow 2% a year",
    });
  });

  it("divides by twelve before rounding when the page shows months", () => {
    expect(pageOf(argsOf(), "month").spendingLines[0]).toBe(
      "At age 75: estimate ~£1,750 a month. Your target from age 75: £1,667 a month. Difference at age 75: ~£83 a month above your target.",
    );
  });

  it("gives the figures and words it gave without them while the area is off", () => {
    const off = pageOf(argsOf({}, false));
    const none = pageOf(argsOf({ spendingSteps: [] }, false));
    expect({ ...off, saved: null }).toEqual({ ...none, saved: null });
    expect(off.saved.plan).toEqual(none.saved.plan);
    expect(off.hero.value).toBe("~£23,500");
    expect(off.spendingLines).toEqual([]);
  });

  it("says when a change applies from the start, or falls after the plan ends", () => {
    const steps = [
      { fromAge: 60, yearlyAmount: 25_000 },
      { fromAge: 66, yearlyAmount: 24_000 },
      { fromAge: 90, yearlyAmount: 10_000 },
    ];
    const page = pageOf(argsOf({ spendingSteps: steps }));
    expect(page.hero.subline).toBe("Your target: £24,000 a year.");
    expect(page.hero.label).toBe("Estimated yearly income from age 67");
    expect(page.spendingLines).toEqual([
      "Your spending from age 66 applies from the start of this plan.",
      "Your spending from age 90 is not used, because this plan ends at age 87.",
    ]);
  });

  it("does not use the changes without a target", () => {
    expect(pageOf(argsOf({ target: null })).spendingLines).toEqual([
      "Your spending changes are not used, because there is no yearly target above £0.",
    ]);
  });

  it("gives each figure for one age when the State Pension starts after a change", () => {
    const later = { statePensionAge: 80, statePensionAnnualForecastGbp: 10_000 };
    // The pot alone pays £21,000 at 75; from 80 the State Pension adds to it.
    expect(pageOf(argsOf(later)).spendingLines[0]).toMatch(
      /^At age 75: estimate ~£21,000 a year\./,
    );
    expect(scenarioOf(argsOf(later)).note).toContain("Estimated income tax: £0 a year at age 67.");
    // One that starts after the plan: the pots' card keeps to a year of the plan.
    const after = pageOf(argsOf({ ...later, statePensionAge: 88 })).strip?.[2];
    expect(after).toMatchObject({
      value: "~£27,300",
      subtext: "A year at age 67, if investments grow 2% a year",
    });
  });

  it("says nothing of savings and pensions when there are none", () => {
    const page = pageOf({ ...argsOf(), accounts: [] });
    expect(page.spendingLines).toHaveLength(1);
  });

  it("follows the what-if's ages", () => {
    expect(scenarioOf().spendingLines).toEqual(pageOf().spendingLines);
    expect(scenarioOf().resultLabel).toBe("Estimated yearly income at age 67");
    const later = scenarioOf(argsOf(), { retirementAge: 76 });
    expect(later.note).toContain("Your target: £20,000 a year.");
    expect(later.spendingLines).toEqual([
      "Your spending from age 75 applies from the start of this plan.",
    ]);
  });

  it("puts the State Pension and the tax notes at an age too", () => {
    const plan = { statePensionAge: 70, statePensionAnnualForecastGbp: 10_000 };
    const scenario = scenarioOf(argsOf(plan), { withdrawalMethod: "lumpSum" });
    expect(scenario.row?.label).toBe("At State Pension age (70)");
    expect(scenario.drawer?.caseIncomeHeading).toBe("Yearly income after tax at age 67");
    expect(scenario.drawer?.incomeTaxNotes.join(" ")).toContain(
      "The rest is taken in line with your spending and taxed.",
    );
    expect(pageOf(argsOf(plan)).strip?.[0].subtext).toBe("A year from age 70, after income tax");
    // The pots' card is for the same year as the State Pension beside it.
    expect(pageOf(argsOf(plan)).strip?.[2].subtext).toBe(
      "A year at age 70, if investments grow 2% a year",
    );
  });
});

const row = (fromAge: string, yearlyAmount: string, key = 0) => ({ key, fromAge, yearlyAmount });
const save = (change: Partial<RetirementPlanForm>, offered = true) =>
  retirementPlanSaveBody({ ...retirementPlanFormSeed(PLAN), ...change }, [], offered);

const errorOf = (change: Partial<RetirementPlanForm>) => {
  const result = save(change);
  return result.ok ? null : result.error;
};

describe("the form's spending changes", () => {
  it("seeds and saves them, leaving out an empty row", () => {
    expect(retirementPlanFormSeed(PLAN).spendingSteps).toEqual([row("75", "20000")]);
    const saved = save({ spendingSteps: [row("75", "20,000"), row("", "", 1)] });
    expect(saved).toMatchObject({ ok: true, body: { spendingSteps: [STEP] } });
    expect(save({ spendingSteps: [] })).toMatchObject({ ok: true, body: { spendingSteps: [] } });
  });

  it("never names them, or checks them, while the area is off", () => {
    const saved = save({ spendingSteps: [row("5", "")] }, false);
    expect(saved.ok && saved.body.spendingSteps).toBeUndefined();
  });

  it("asks for ages inside the plan, each later than the one before", () => {
    const outside =
      "Change 1: enter an age after your retirement age and before the age your plan ends.";
    expect(errorOf({ spendingSteps: [row("67", "20000")] })).toBe(outside);
    expect(errorOf({ spendingSteps: [row("87", "20000")] })).toBe(outside);
    // Outside what the API takes, with no ages in the plan to hold it to.
    for (const age of ["10", "120"]) {
      expect(errorOf({ retirementAge: "", planToAge: "", spendingSteps: [row(age, "9000")] })).toBe(
        outside,
      );
    }
    expect(errorOf({ spendingSteps: [row("68", "20000"), row("86", "9000", 1)] })).toBeNull();
    for (const second of ["75", "70"]) {
      expect(errorOf({ spendingSteps: [row("75", "20000"), row(second, "9000", 1)] })).toBe(
        "Change 2: enter a later age than the change before it.",
      );
    }
  });

  it("asks for both figures, above nothing, and a target to change from", () => {
    for (const bad of [row("75", ""), row("75", "0")]) {
      expect(errorOf({ spendingSteps: [bad] })).toBe("Change 1: enter a yearly amount above £0.");
    }
    for (const bad of [row("", "20000"), row("7.5", "20000")]) {
      expect(errorOf({ spendingSteps: [bad] })).toBe(
        "Change 1: enter the age this change starts from, as a whole number.",
      );
    }
    const noTarget = "Enter a yearly target above £0 to use spending that changes with age.";
    expect(errorOf({ typedTarget: "" })).toBe(noTarget);
    expect(errorOf({ typedTarget: "0" })).toBe(noTarget);
    expect(errorOf({ typedTarget: "", targetMode: "budget" })).toBeNull();
  });

  it("names the change at fault by its place in the form, and marks its field", () => {
    const rows = [row("75", "20000", 4), row("", "", 5), row("95", "9000", 6)];
    expect(save({ spendingSteps: rows })).toEqual({
      ok: false,
      error: "Change 3: enter an age after your retirement age and before the age your plan ends.",
      row: {
        list: "spendingSteps",
        key: 6,
        field: "fromAge",
        error: "Enter an age after your retirement age and before the age your plan ends.",
      },
    });
  });

  it("adds rows up to the most a plan holds", () => {
    let rows = [row("75", "20000", 4)];
    for (let i = 0; i < 5; i++) {
      rows = withSpendingStepAdded(rows);
    }
    expect(rows.map((r) => r.key)).toEqual([4, 5, 6]);
    expect(rows).toHaveLength(RETIREMENT_SPENDING_STEPS_MAX);
  });
});
