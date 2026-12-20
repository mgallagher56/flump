// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  combineHouseholdRetirement,
  householdRetirementMemberFromPlan,
} from "./household-retirement.js";
import type { HouseholdRetirementMember } from "./household-retirement.js";
import { computeRetirementPlan, retirementArgsFromRows } from "./retirement-page.js";

/** A member retiring at 67 from age 40, with no State Pension phase to change their figure. */
const member = (overrides: Partial<HouseholdRetirementMember>): HouseholdRetirementMember => ({
  addedBy: "you",
  currentAge: 40,
  retirementAge: 67,
  planToAge: 95,
  yearlyIncomeAfterTaxGbp: { lower: 18_000, middle: 22_500.5, higher: 27_000.25 },
  yearlyIncomeFromStatePensionAgeAfterTaxGbp: null,
  statePensionAge: null,
  statePensionYearlyGbp: null,
  ...overrides,
});

const you = member({});
const other = member({
  addedBy: "other",
  yearlyIncomeAfterTaxGbp: { lower: 12_000, middle: 15_000.75, higher: 19_999.8 },
});

describe("combineHouseholdRetirement (E34 C6)", () => {
  it("adds the two after-tax incomes per case, tax already worked out per person", () => {
    // By hand: lower 18,000.00 + 12,000.00 = 30,000.00; middle 22,500.50 + 15,000.75 = 37,501.25;
    // higher 27,000.25 + 19,999.80 = 47,000.05. Both retire at 67 from 40: 27 years from now.
    const result = combineHouseholdRetirement([you, other], null);
    expect(result.combined).toEqual({
      yearsFromNow: 27,
      ages: [
        { addedBy: "you", age: 67 },
        { addedBy: "other", age: 67 },
      ],
      fromLaterRetirement: false,
      yearlyIncomeAfterTaxGbp: { lower: 30_000, middle: 37_501.25, higher: 47_000.05 },
    });
    expect(result.target).toBeNull();
  });

  it("keeps each State Pension with its person and never pools it", () => {
    // By hand: you £11,973.00 a year, the other member £9,000.00; each stays on its own row, and
    // the combined figure carries no State Pension field (no £20,973.00 anywhere).
    const result = combineHouseholdRetirement(
      [member({ statePensionYearlyGbp: 11_973 }), { ...other, statePensionYearlyGbp: 9000 }],
      null,
    );
    expect(result.members).toEqual([
      {
        addedBy: "you",
        fromAge: 67,
        yearlyIncomeAfterTaxGbp: you.yearlyIncomeAfterTaxGbp,
        statePensionYearlyGbp: 11_973,
      },
      {
        addedBy: "other",
        fromAge: 67,
        yearlyIncomeAfterTaxGbp: other.yearlyIncomeAfterTaxGbp,
        statePensionYearlyGbp: 9000,
      },
    ]);
    expect(Object.keys(result.combined ?? {}).sort()).toEqual([
      "ages",
      "fromLaterRetirement",
      "yearlyIncomeAfterTaxGbp",
      "yearsFromNow",
    ]);
    expect(JSON.stringify(result)).not.toContain("20973");
  });

  describe("different retirement ages: the combined figure starts at the later retirement", () => {
    // You: 50 now, retire at 60 (in 10 years); pots only £20,000 / £24,000 / £28,000, and from
    // State Pension age £30,000 / £34,000 / £38,000. The other member: 45 now, retires at 66 (in
    // 21 years) on £15,000 / £18,000 / £21,000. The later retirement is 21 years from now, when
    // you are 50 + 21 = 71 and they are 45 + 21 = 66.
    const early = (statePensionAge: number) =>
      member({
        currentAge: 50,
        retirementAge: 60,
        statePensionAge,
        yearlyIncomeAfterTaxGbp: { lower: 20_000, middle: 24_000, higher: 28_000 },
        yearlyIncomeFromStatePensionAgeAfterTaxGbp: {
          lower: 30_000,
          middle: 34_000,
          higher: 38_000,
        },
      });
    const later = member({
      addedBy: "other",
      currentAge: 45,
      retirementAge: 66,
      yearlyIncomeAfterTaxGbp: { lower: 15_000, middle: 18_000, higher: 21_000 },
    });

    it("uses your State Pension phase when it has started by then (at 71, from 67 or 71)", () => {
      // By hand: 30,000 + 15,000 = 45,000; 34,000 + 18,000 = 52,000; 38,000 + 21,000 = 59,000.
      for (const statePensionAge of [67, 71]) {
        expect(combineHouseholdRetirement([early(statePensionAge), later], null).combined).toEqual({
          yearsFromNow: 21,
          ages: [
            { addedBy: "you", age: 71 },
            { addedBy: "other", age: 66 },
          ],
          fromLaterRetirement: true,
          yearlyIncomeAfterTaxGbp: { lower: 45_000, middle: 52_000, higher: 59_000 },
        });
      }
    });

    it("uses your pots-only figure when your State Pension starts after then (at 72)", () => {
      // By hand: 20,000 + 15,000 = 35,000; 24,000 + 18,000 = 42,000; 28,000 + 21,000 = 49,000.
      const combined = combineHouseholdRetirement([early(72), later], null).combined;
      expect(combined?.yearlyIncomeAfterTaxGbp).toEqual({
        lower: 35_000,
        middle: 42_000,
        higher: 49_000,
      });
    });

    it("gives no combined figure when your plan has ended before the other retires", () => {
      // You are 71 when they retire: a plan to 71 has ended (no pots left), a plan to 72 has not.
      expect(
        combineHouseholdRetirement([{ ...early(67), planToAge: 71 }, later], null).combined,
      ).toBeNull();
      expect(
        combineHouseholdRetirement([{ ...early(67), planToAge: 72 }, later], null).combined,
      ).not.toBeNull();
    });
  });

  it("compares the combined figure with the household target, per case", () => {
    // By hand, target £40,000.00: 30,000.00 - 40,000 = -10,000.00; 37,501.25 - 40,000 =
    // -2,498.75; 47,000.05 - 40,000 = 7,000.05.
    expect(combineHouseholdRetirement([you, other], 40_000).target).toEqual({
      yearlyGbp: 40_000,
      differenceGbp: { lower: -10_000, middle: -2498.75, higher: 7000.05 },
    });
    // A target equal to the middle case is a difference of exactly 0.
    expect(combineHouseholdRetirement([you, other], 37_501.25).target?.differenceGbp?.middle).toBe(
      0,
    );
  });

  it("with one member only, the combined figure is that member's own", () => {
    // By hand: 25 years from now (65 - 40), the other member's own £12,000.00 / £15,000.75 /
    // £19,999.80, unchanged; the target £20,000.00 less each: -8,000.00, -4,999.25, -0.20.
    const result = combineHouseholdRetirement([{ ...other, retirementAge: 65 }], 20_000);
    expect(result.combined).toEqual({
      yearsFromNow: 25,
      ages: [{ addedBy: "other", age: 65 }],
      fromLaterRetirement: false,
      yearlyIncomeAfterTaxGbp: { lower: 12_000, middle: 15_000.75, higher: 19_999.8 },
    });
    expect(result.target?.differenceGbp).toEqual({ lower: -8000, middle: -4999.25, higher: -0.2 });
  });

  it("no one sharing: no members, no combined figure, and a target with nothing to compare", () => {
    expect(combineHouseholdRetirement([], 30_000)).toEqual({
      members: [],
      combined: null,
      target: { yearlyGbp: 30_000, differenceGbp: null },
    });
  });

  it("gives no combined figure when a member's income tax could not be worked out", () => {
    const refused = { ...other, yearlyIncomeAfterTaxGbp: null };
    const result = combineHouseholdRetirement([you, refused], 40_000);
    expect(result.combined).toBeNull();
    expect(result.target).toEqual({ yearlyGbp: 40_000, differenceGbp: null });
    expect(result.members[1]?.yearlyIncomeAfterTaxGbp).toBeNull();
  });

  it("reads each phase only when its own figure and age are there", () => {
    const fromStatePension = { lower: 30_000, middle: 34_000, higher: 38_000 };
    // No State Pension age: the first-year figure (£18,000.00 / £22,500.50 / £27,000.25), never
    // the State Pension phase, even if one were given.
    const noAge = member({ yearlyIncomeFromStatePensionAgeAfterTaxGbp: fromStatePension });
    expect(combineHouseholdRetirement([noAge], null).combined?.yearlyIncomeAfterTaxGbp).toEqual(
      you.yearlyIncomeAfterTaxGbp,
    );
    // State Pension started (67, retiring at 67) but no figure for it: the first-year figure.
    const noPhase = member({ statePensionAge: 67 });
    expect(combineHouseholdRetirement([noPhase], null).combined?.yearlyIncomeAfterTaxGbp).toEqual(
      you.yearlyIncomeAfterTaxGbp,
    );
    // No first-year figure (income tax refused): no total, even with a State Pension phase.
    const refused = member({
      statePensionAge: 67,
      yearlyIncomeAfterTaxGbp: null,
      yearlyIncomeFromStatePensionAgeAfterTaxGbp: fromStatePension,
    });
    expect(combineHouseholdRetirement([refused], null).combined).toBeNull();
  });

  it("a retirement already begun starts now, not in the past", () => {
    // 70 now, retired at 66: 0 years from now (not -4), aged 70; the other member 40 now: 27 years.
    const retired = member({ currentAge: 70, retirementAge: 66, planToAge: 100 });
    const combined = combineHouseholdRetirement([retired, other], null).combined;
    expect(combined?.yearsFromNow).toBe(27);
    expect(combined?.ages).toEqual([
      { addedBy: "you", age: 97 },
      { addedBy: "other", age: 67 },
    ]);
    expect(combineHouseholdRetirement([retired], null).combined?.yearsFromNow).toBe(0);
  });
});

/** A plan from saved rows with no pots, born in 1980, worked out on 20 December 2026. */
const savedPlan = (statePension: boolean) =>
  computeRetirementPlan(
    retirementArgsFromRows(
      {
        userProfile: { birthYear: 1980 },
        accounts: [],
        budgetEntries: [],
        retirementPlan: {
          retirementAge: 62,
          planToAge: 90,
          statePensionAge: statePension ? 67 : null,
          statePensionAnnualForecastGbp: statePension ? 11_973 : null,
        },
      },
      new Date("2026-12-20T12:00:00Z"),
    ),
  ).plan;

describe("householdRetirementMemberFromPlan (E34 C6)", () => {
  it("reads the member's own after-tax figures, ages and State Pension from their plan", () => {
    const plan = savedPlan(true);
    if (!plan) {
      throw new Error("expected a plan");
    }
    // By hand: 2026 - 1980 = 46 now, retiring at 62 with a plan to 90. No pots, so the first year
    // of retirement (62, before the State Pension at 67) has no income: £0.00 in every case. From
    // 67 the State Pension of £11,973.00 is under the £12,570 personal allowance: £11,973.00.
    expect(householdRetirementMemberFromPlan("other", plan)).toEqual({
      addedBy: "other",
      currentAge: 46,
      retirementAge: 62,
      planToAge: 90,
      yearlyIncomeAfterTaxGbp: { lower: 0, middle: 0, higher: 0 },
      yearlyIncomeFromStatePensionAgeAfterTaxGbp: {
        lower: 11_973,
        middle: 11_973,
        higher: 11_973,
      },
      statePensionAge: 67,
      statePensionYearlyGbp: 11_973,
    });
  });

  it("a plan with the State Pension left out gives no State Pension figures", () => {
    const plan = savedPlan(false);
    if (!plan) {
      throw new Error("expected a plan");
    }
    expect(householdRetirementMemberFromPlan("you", plan)).toMatchObject({
      addedBy: "you",
      statePensionAge: null,
      statePensionYearlyGbp: null,
      yearlyIncomeFromStatePensionAgeAfterTaxGbp: null,
    });
  });
});
