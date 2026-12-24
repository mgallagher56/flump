import { describe, expect, it } from "vite-plus/test";
import type { BuildRetirementPlanInputArgs } from "./retirement-input.js";
import { selectRetirementPage, selectRetirementScenario } from "./retirement-page.js";
import type { RetirementPeriod, RetirementScenarioValues } from "./retirement-page.js";

/**
 * The Retirement page by the month. The yearly figures are the hand-worked ones in
 * `docs/tax-sources/pension-access-age.md`; the monthly ones were worked separately by the
 * fable-decider on 22 December 2026: each yearly figure / 12, then rounded.
 */
const now = new Date("2026-12-22T12:00:00Z");
const formatPounds = (n: number) => `£${n.toLocaleString("en-GB")}`;
const args = (over: Partial<BuildRetirementPlanInputArgs["plan"]> = {}) =>
  ({
    plan: {
      retirementAge: 50,
      planToAge: 90,
      statePensionAge: 67,
      statePensionAnnualForecastGbp: 12_547.6,
      target: { kind: "typed", yearlyAmount: 20_000 },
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

/** Growth equal to inflation, so every pot stays as it is and can be divided by hand. */
const NO_GROWTH = { growthRates: { lower: 0.02, middle: 0.02, higher: 0.02 }, inflationRate: 0.02 };

const pageOf = (planArgs: BuildRetirementPlanInputArgs, period?: RetirementPeriod) =>
  selectRetirementPage({ planArgs, accountDetails: [], formatPounds, period });
const scenarioOf = (
  planArgs: BuildRetirementPlanInputArgs,
  period: RetirementPeriod,
  values: Partial<RetirementScenarioValues> = {},
) => {
  const page = pageOf(planArgs, period);
  return selectRetirementScenario({
    page,
    planArgs,
    values: { ...page.scenarioSeed, ...values },
    isModified: Object.keys(values).length > 0,
    contributionEdited: false,
    now,
    formatPounds,
  });
};

const monthlyNoteFor = (yearlyAmount: number) =>
  scenarioOf(args({ target: { kind: "typed", yearlyAmount } }), "month").note;

describe("the retirement page by the month", () => {
  it("shows a twelfth of each yearly figure, rounded after dividing", () => {
    const page = pageOf(args(), "month");
    // 4,580.91 / 12 = 381.74; 20,216.97 / 12 = 1,684.75; 20,000 / 12 = 1,666.67.
    expect(page.hero.label).toBe("Estimated monthly income from age 50");
    expect(page.hero.value).toBe("~£382");
    expect(page.hero.subline).toBe("Your target: £1,667 a month (£20,000 a year).");
    expect(page.pensionAccessLine).toMatch(/ Estimate from age 57: ~£1,680 a month\.$/);
    expect(page.periodNote).toBe(
      "A month here is one twelfth of the yearly estimate. The State Pension is usually paid every 4 weeks, so the amount in a calendar month can differ.",
    );
  });

  it("says a month on every card of the strip", () => {
    const rented = { ...args(), housingStatus: "renting", monthlyHousingCostGbp: 1000 };
    const { hero, strip } = pageOf(rented, "month");
    expect(hero.subline).toBe(
      "Your housing costs are not taken off, so count them in your target of £1,667 a month (£20,000 a year).",
    );
    // 12,547.60 / 12 = 1,045.63, less than the personal allowance, so untaxed: an exact figure.
    expect(strip?.[0].value).toBe("£1,046");
    expect(strip?.map((card) => card.subtext)).toEqual([
      "A month from age 67, after income tax",
      "A month from age 67 after income tax, if investments grow 5% a year",
      "A month, if investments grow 5% a year",
      "Rent a month, for life",
    ]);
    // The saved monthly rent, back as it was typed.
    expect(strip?.[3].value).toBe("~£1,000");
  });

  it("writes the what-if and its note by the month", () => {
    const view = scenarioOf(args(), "month");
    expect(view.resultLabel).toBe("Estimated monthly income from age 50");
    expect(view.resultFigure).toBe("~£382");
    // 30,423.64 / 12 = 2,535.30.
    expect(view.pensionRow?.value).toBe("~£1,680 a month");
    expect(view.row?.value).toBe("~£2,540 a month");
    // As shown, so the figures add up: 382 - 1,667 = -1,285 and 1,680 - 1,667 = 13.
    expect(view.note).toBe(
      "Your target: £1,667 a month (£20,000 a year). Difference: ~£1,285 a month below your target. Difference from age 57: ~£13 a month above your target. Pensions are counted from age 57. Estimated income tax: £0 a month at age 50 and £0 a month at age 57.",
    );
    expect(view.drawer?.wholeYearNote).toBe(
      "The figures by growth case and by age are for a whole year.",
    );
    // The tables and the State Pension line keep their yearly figures.
    expect(view.drawer?.caseRows).toEqual(scenarioOf(args(), "year").drawer?.caseRows);
    expect(view.drawer?.yearRows).toEqual(scenarioOf(args(), "year").drawer?.yearRows);
    expect(view.drawer?.statePensionLine).toContain("£12,548 a year");
  });

  it("compares the monthly figures shown, half pounds and all", () => {
    // 20,010 / 12 = 1,667.50, shown as £1,668 in both sums: 382 - 1,668 and 1,680 - 1,668.
    expect(monthlyNoteFor(20_010)).toContain(
      "Your target: £1,668 a month (£20,010 a year). Difference: ~£1,286 a month below your target. Difference from age 57: ~£12 a month above your target.",
    );
    expect(monthlyNoteFor(4584)).toContain(" Difference: too small to show once rounded.");
  });

  it("writes the changes by the month, and leaves the lump sum whole", () => {
    const view = scenarioOf(args(), "month", { retirementAge: 52, withdrawalMethod: "lumpSum" });
    expect(view.note).toContain(" Tax-free lump sum at age 57: ~£81,800.");
    // No real growth: the ISA is 80,000 / 40 = 2,000 a year from 50 and 80,000 / 38 = 2,105.26
    // from 52, so both changes are 105.26 a year, 8.77 a month. No tax is due on either.
    const flat = scenarioOf(args(NO_GROWTH), "month", { retirementAge: 52 });
    expect(flat.note).toMatch(
      / Change from your saved plan: ~£9 a month more\. Change from your saved plan from age 57: ~£9 a month more\.$/,
    );
  });

  it("writes the income tax at both ages by the month", () => {
    // State Pension 18,570 from 50: (18,570 - 12,570) x 20% = 1,200 a year, 100 a month. From 57,
    // 1,000,000 / 33 = 30,303.03 of pension, 75% of it taxed: (22,727.27 + 18,570 - 12,570) x 20%
    // = 5,745.45 a year, 478.79 a month.
    const taxed = {
      ...args({ ...NO_GROWTH, statePensionAge: 50, statePensionAnnualForecastGbp: 18_570 }),
      accounts: [{ id: "pen", type: "Pension", balance: 1_000_000 }],
    };
    expect(scenarioOf(taxed, "month").note).toContain(
      " Estimated income tax: ~£100 a month at age 50 and ~£479 a month at age 57.",
    );
  });

  it("says under £1 for an amount too small to show by the month, never £0", () => {
    // £100 with no growth over 40 years is £2.50 a year, 21p a month.
    const tiny = {
      ...args({
        ...NO_GROWTH,
        target: { kind: "typed", yearlyAmount: 5 },
        statePensionAge: null,
      }),
      accounts: [{ id: "isa", type: "ISA", balance: 100 }],
    };
    expect(pageOf(tiny, "month").hero.value).toBe("under £1");
    expect(pageOf(tiny).hero.value).toBe("~£3");
    // Short of a £5 target by £2.50 a year; retiring at 60 gives 100 / 30 = 3.33, up 83p a year.
    expect(scenarioOf(tiny, "month", { retirementAge: 60 }).note).toBe(
      "Your target: under £1 a month (£5 a year). Difference: under £1 a month below your target. Estimated income tax: £0 a month. Change from your saved plan: under £1 a month more.",
    );
    expect(pageOf({ ...tiny, accounts: [] }, "month").hero.value).toBe("£0");
  });

  it("names the month without a plan, and before tax when income tax is refused", () => {
    const none = pageOf({ ...args(), plan: null }, "month");
    expect(none.hero.label).toBe("Estimated monthly income in retirement");
    expect(none.periodNote).toBeNull();
    const refused = pageOf(
      { ...args(), taxRegion: "SCOTLAND", now: new Date("2027-06-15T12:00:00Z"), birthYear: 1987 },
      "month",
    );
    expect(refused.hero.label).toBe("Estimated monthly income before tax from age 50");
    expect(refused.strip?.[1].subtext).toBe(
      "A month from age 57 before tax, if investments grow 5% a year",
    );
  });

  it("shows the year unless told otherwise, with no line about months", () => {
    const page = pageOf(args());
    expect(page).toEqual(pageOf(args(), "year"));
    expect(page.hero.label).toBe("Estimated yearly income from age 50");
    expect(page.periodNote).toBeNull();
    expect(scenarioOf(args(), "year").drawer?.wholeYearNote).toBeNull();
  });
});
