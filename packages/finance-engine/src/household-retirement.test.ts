// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  combineHouseholdRetirement,
  householdRetirementMemberFromPlan,
} from "./household-retirement.js";
import type { HouseholdRetirementMember } from "./household-retirement.js";
import { computeRetirementPlan, retirementArgsFromRows } from "./retirement-page.js";
import { calculateRetirementPlan } from "./retirement.js";
import type { RetirementGrowthBand } from "./retirement.js";

type Band = RetirementGrowthBand<number>;

/** A plan's yearly incomes: each band from its age until the next one, or the plan's end. */
const years = (planToAge: number, ...phases: Array<[fromAge: number, income: Band]>) =>
  phases.flatMap(([fromAge, income], i) =>
    Array.from({ length: (phases[i + 1]?.[0] ?? planToAge) - fromAge }, () => income),
  );

const YOUR_INCOME: Band = { lower: 18_000, middle: 22_500.5, higher: 27_000.25 };
const OTHER_INCOME: Band = { lower: 12_000, middle: 15_000.75, higher: 19_999.8 };

/** A member retiring at 67 from age 40 with a plan to 95, on the same income every year. */
const member = (overrides: Partial<HouseholdRetirementMember>): HouseholdRetirementMember => ({
  addedBy: "you",
  currentAge: 40,
  retirementAge: 67,
  incomeAfterTaxByYearGbp: years(95, [67, YOUR_INCOME]),
  statePensionAge: null,
  statePensionYearlyGbp: null,
  ...overrides,
});

const you = member({});
const other = member({
  addedBy: "other",
  incomeAfterTaxByYearGbp: years(95, [67, OTHER_INCOME]),
});

const early = (statePensionAge: number, planToAge = 95) =>
  member({
    currentAge: 50,
    retirementAge: 60,
    statePensionAge,
    incomeAfterTaxByYearGbp: years(
      planToAge,
      [60, { lower: 20_000, middle: 24_000, higher: 28_000 }],
      [Math.min(statePensionAge, planToAge), { lower: 30_000, middle: 34_000, higher: 38_000 }],
    ),
  });

describe("combineHouseholdRetirement (E34 C6)", () => {
  it("adds the two after-tax incomes per case, tax already worked out per person", () => {
    // By hand: lower 18,000.00 + 12,000.00 = 30,000.00; middle 22,500.50 + 15,000.75 = 37,501.25;
    // higher 27,000.25 + 19,999.80 = 47,000.05. Both retire at 67 from 40: 27 years from now.
    const result = combineHouseholdRetirement([you, other], null);
    expect(result.combined).toEqual({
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
        retirementAge: 67,
        alreadyRetired: false,
        yearlyIncomeAfterTaxGbp: YOUR_INCOME,
        incomeUnavailable: null,
        includesStatePension: false,
        statePensionYearlyGbp: 11_973,
      },
      {
        addedBy: "other",
        retirementAge: 67,
        alreadyRetired: false,
        yearlyIncomeAfterTaxGbp: OTHER_INCOME,
        incomeUnavailable: null,
        includesStatePension: false,
        statePensionYearlyGbp: 9000,
      },
    ]);
    // No age, date or count of years in the combined block.
    expect(Object.keys(result.combined ?? {}).sort()).toEqual([
      "fromLaterRetirement",
      "yearlyIncomeAfterTaxGbp",
    ]);
    expect(JSON.stringify(result)).not.toContain("20973");
  });

  describe("different retirement ages: the combined figure starts at the later retirement", () => {
    // You: 50 now, retire at 60 (in 10 years); pots only £20,000 / £24,000 / £28,000, and from
    // State Pension age £30,000 / £34,000 / £38,000. The other member: 45 now, retires at 66 (in
    // 21 years) on £15,000 / £18,000 / £21,000. The later retirement is 21 years from now, when
    // you are 50 + 21 = 71 and they are 45 + 21 = 66.
    const later = member({
      addedBy: "other",
      currentAge: 45,
      retirementAge: 66,
      incomeAfterTaxByYearGbp: years(95, [66, { lower: 15_000, middle: 18_000, higher: 21_000 }]),
    });

    it("uses your State Pension phase when it has started by then (at 71, from 67 or 71)", () => {
      // By hand: 30,000 + 15,000 = 45,000; 34,000 + 18,000 = 52,000; 38,000 + 21,000 = 59,000.
      for (const statePensionAge of [67, 71]) {
        expect(combineHouseholdRetirement([early(statePensionAge), later], null).combined).toEqual({
          fromLaterRetirement: true,
          yearlyIncomeAfterTaxGbp: { lower: 45_000, middle: 52_000, higher: 59_000 },
        });
      }
    });

    it("each card shows the income in force at the later retirement, so the cards add up", () => {
      // By hand: at 71 your State Pension (from 67) has started, so your card shows 30,000 /
      // 34,000 / 38,000 with your State Pension in it, not your first-year 20,000 / 24,000 /
      // 28,000. Their card shows 15,000 / 18,000 / 21,000 (no State Pension age given). The cards
      // add up to the combined figure: 30,000 + 15,000 = 45,000 (not 20,000 + 15,000 = 35,000);
      // 34,000 + 18,000 = 52,000; 38,000 + 21,000 = 59,000.
      const result = combineHouseholdRetirement([early(67), later], null);
      expect(result.members).toEqual([
        {
          addedBy: "you",
          retirementAge: 60,
          alreadyRetired: false,
          yearlyIncomeAfterTaxGbp: { lower: 30_000, middle: 34_000, higher: 38_000 },
          incomeUnavailable: null,
          includesStatePension: true,
          statePensionYearlyGbp: null,
        },
        {
          addedBy: "other",
          retirementAge: 66,
          alreadyRetired: false,
          yearlyIncomeAfterTaxGbp: { lower: 15_000, middle: 18_000, higher: 21_000 },
          incomeUnavailable: null,
          includesStatePension: false,
          statePensionYearlyGbp: null,
        },
      ]);
      for (const c of ["lower", "middle", "higher"] as const) {
        const cardsSum =
          (result.members[0]?.yearlyIncomeAfterTaxGbp?.[c] ?? 0) +
          (result.members[1]?.yearlyIncomeAfterTaxGbp?.[c] ?? 0);
        expect(cardsSum).toBe(result.combined?.yearlyIncomeAfterTaxGbp[c]);
      }
    });

    it("uses your pots-only figure when your State Pension starts after then (at 72)", () => {
      // By hand: 20,000 + 15,000 = 35,000; 24,000 + 18,000 = 42,000; 28,000 + 21,000 = 49,000.
      // Your card shows 20,000 / 24,000 / 28,000 with no State Pension in it (72 is after 71).
      const result = combineHouseholdRetirement([early(72), later], null);
      expect(result.combined?.yearlyIncomeAfterTaxGbp).toEqual({
        lower: 35_000,
        middle: 42_000,
        higher: 49_000,
      });
      expect(result.members[0]).toMatchObject({
        yearlyIncomeAfterTaxGbp: { lower: 20_000, middle: 24_000, higher: 28_000 },
        includesStatePension: false,
      });
    });

    it("gives no combined figure when your plan has ended before the other retires", () => {
      // You are 71 when they retire: a plan to 71 has ended (no pots left), a plan to 72 has not.
      const ended = combineHouseholdRetirement([early(67, 71), later], null);
      expect(ended.combined).toBeNull();
      // Your card has no income in force then; theirs still shows 15,000 / 18,000 / 21,000.
      expect(ended.members[0]?.yearlyIncomeAfterTaxGbp).toBeNull();
      expect(ended.members[0]?.incomeUnavailable).toBe("planEnded");
      expect(ended.members[0]?.includesStatePension).toBe(false);
      expect(ended.members[1]?.yearlyIncomeAfterTaxGbp?.lower).toBe(15_000);
      expect(ended.members[1]?.incomeUnavailable).toBeNull();
      // A plan to 72 has one year left at 71: your State Pension phase, 30,000 / 34,000 / 38,000.
      const notEnded = combineHouseholdRetirement([early(67, 72), later], null);
      expect(notEnded.combined?.yearlyIncomeAfterTaxGbp.lower).toBe(45_000);
      expect(notEnded.members[0]).toMatchObject({
        yearlyIncomeAfterTaxGbp: { lower: 30_000, middle: 34_000, higher: 38_000 },
        incomeUnavailable: null,
      });
    });

    it("says the tax could not be worked out, not that the plan ended, when both hold", () => {
      // You are 71 when they retire, with a plan to 71 (ended) and no after-tax figure (refused).
      // The tax reason is given: a refused figure is missing whatever the age.
      const both = combineHouseholdRetirement(
        [{ ...early(67, 71), incomeAfterTaxByYearGbp: null }, later],
        null,
      );
      expect(both.combined).toBeNull();
      expect(both.members[0]).toMatchObject({
        yearlyIncomeAfterTaxGbp: null,
        incomeUnavailable: "taxNotWorkedOut",
      });
    });
  });

  /** The cases signed by the fable-decider on 23 December 2026, worked by hand from the bands. */
  describe("the years before both have retired", () => {
    const later = member({
      addedBy: "other",
      currentAge: 45,
      retirementAge: 66,
      incomeAfterTaxByYearGbp: years(95, [66, { lower: 15_000, middle: 18_000, higher: 21_000 }]),
    });
    const firstYear = {
      retiredFirst: "you",
      yearlyIncomeAfterTaxGbp: { lower: 20_000, middle: 24_000, higher: 28_000 },
      includesStatePension: false,
    };

    it("this year's income for one already retired, not the later one", () => {
      const retired = member({
        currentAge: 70,
        retirementAge: 70,
        statePensionAge: 67,
        incomeAfterTaxByYearGbp: years(
          100,
          [70, { lower: 25_000, middle: 29_000, higher: 33_000 }],
          [80, { lower: 22_000, middle: 25_000, higher: 28_000 }],
        ),
      });
      const result = combineHouseholdRetirement([retired, other], null);
      expect(result.beforeBothRetired).toEqual({
        retiredFirst: "you",
        yearlyIncomeAfterTaxGbp: { lower: 25_000, middle: 29_000, higher: 33_000 },
        includesStatePension: true,
      });
      expect(result.members[0]?.yearlyIncomeAfterTaxGbp?.middle).toBe(25_000);
      expect(result.combined?.yearlyIncomeAfterTaxGbp).toEqual({
        lower: 34_000,
        middle: 40_000.75,
        higher: 47_999.8,
      });
    });

    it("none when they retire in the same year, whatever their ages", () => {
      const older = {
        ...other,
        currentAge: 45,
        retirementAge: 72,
        incomeAfterTaxByYearGbp: years(95, [72, OTHER_INCOME]),
      };
      const result = combineHouseholdRetirement([you, older], null);
      expect(result.beforeBothRetired).toBeNull();
      expect(result.combined?.fromLaterRetirement).toBe(false);
    });

    it("the first year, before a State Pension that starts between, with no age or date", () => {
      const result = combineHouseholdRetirement([early(67), later], 40_000);
      expect(result.beforeBothRetired).toEqual(firstYear);
      expect(Object.keys(result.beforeBothRetired ?? {}).sort()).toEqual([
        "includesStatePension",
        "retiredFirst",
        "yearlyIncomeAfterTaxGbp",
      ]);
      expect(result.members[0]?.includesStatePension).toBe(true);
      const swapped = combineHouseholdRetirement(
        [
          { ...later, addedBy: "you" },
          { ...early(67), addedBy: "other" },
        ],
        null,
      );
      expect(swapped.beforeBothRetired).toEqual({ ...firstYear, retiredFirst: "other" });
    });

    it("none when the plan ends before the last of those years", () => {
      // They retire when you are 71, so the last year between is your age 70.
      const [to71, to70] = [71, 70].map((planToAge) =>
        combineHouseholdRetirement([early(67, planToAge), later], null),
      );
      expect(to71?.beforeBothRetired).toEqual(firstYear);
      expect(to71?.combined).toBeNull();
      expect(to70?.beforeBothRetired).toBeNull();
    });

    it("needs the first one's income tax, not the later one's", () => {
      const refused = { incomeAfterTaxByYearGbp: null };
      expect(
        combineHouseholdRetirement([{ ...early(67), ...refused }, later], null).beforeBothRetired,
      ).toBeNull();
      const result = combineHouseholdRetirement([early(67), { ...later, ...refused }], 40_000);
      expect(result.beforeBothRetired).toEqual(firstYear);
      expect(result.combined).toBeNull();
      expect(result.target?.differenceGbp).toBeNull();
    });

    it("none with one member sharing", () => {
      expect(combineHouseholdRetirement([other], 20_000).beforeBothRetired).toBeNull();
    });
  });

  it("reads each member's own estimate for that year, as the tax-free allowance runs out", () => {
    // A £2m pension: 25% of each withdrawal is tax-free until £268,275 has been, so income after
    // tax falls within the plan. The other retires in 10 years, when you are 70.
    const [yours, theirs] = [
      { retirementAge: 60, balanceGbp: 2_000_000 },
      { retirementAge: 70, balanceGbp: 0 },
    ].map(({ retirementAge, balanceGbp }) =>
      calculateRetirementPlan({
        currentAge: 60,
        retirementAge,
        planToAge: 90,
        accounts: [{ type: "Pension", balanceGbp }],
        tax: { taxYear: "2026/27" },
      }),
    );
    if (!yours || !theirs) {
      throw new Error("expected two plans");
    }
    const at70 = yours.yearlySchedule.find((year) => year.age === 70)?.yearlyIncomeAfterTax;
    expect(at70?.middle).toBeLessThan(yours.estimatedYearlyIncomeAfterTaxGbp?.middle ?? 0);
    const result = combineHouseholdRetirement(
      [
        householdRetirementMemberFromPlan("you", yours),
        householdRetirementMemberFromPlan("other", theirs),
      ],
      null,
    );
    expect(result.members[0]?.yearlyIncomeAfterTaxGbp).toEqual(at70);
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
    // By hand: from their own retirement at 65, the other member's own £12,000.00 / £15,000.75 /
    // £19,999.80, unchanged; the target £20,000.00 less each: -8,000.00, -4,999.25, -0.20.
    const result = combineHouseholdRetirement([{ ...other, retirementAge: 65 }], 20_000);
    expect(result.combined).toEqual({
      fromLaterRetirement: false,
      yearlyIncomeAfterTaxGbp: { lower: 12_000, middle: 15_000.75, higher: 19_999.8 },
    });
    expect(result.target?.differenceGbp).toEqual({ lower: -8000, middle: -4999.25, higher: -0.2 });
  });

  it("no one sharing: no members, no combined figure, and a target with nothing to compare", () => {
    expect(combineHouseholdRetirement([], 30_000)).toEqual({
      members: [],
      beforeBothRetired: null,
      combined: null,
      target: { yearlyGbp: 30_000, differenceGbp: null },
    });
  });

  it("gives no combined figure when a member's income tax could not be worked out", () => {
    const refused = { ...other, incomeAfterTaxByYearGbp: null };
    const result = combineHouseholdRetirement([you, refused], 40_000);
    expect(result.combined).toBeNull();
    expect(result.target).toEqual({ yearlyGbp: 40_000, differenceGbp: null });
    expect(result.members[1]?.yearlyIncomeAfterTaxGbp).toBeNull();
    // By hand: both retire at 67 from 40, 27 years out, well inside the plan to 95, so the plan
    // has not ended: the only reason is the tax.
    expect(result.members[1]?.incomeUnavailable).toBe("taxNotWorkedOut");
    expect(result.members[0]?.incomeUnavailable).toBeNull();
  });

  it("says the State Pension is included only once it has started", () => {
    const members = [67, 68].map((statePensionAge) => member({ statePensionAge }));
    expect(
      combineHouseholdRetirement(members, null).members.map((m) => m.includesStatePension),
    ).toEqual([true, false]);
  });

  describe("a retirement already begun gives no age away", () => {
    // The builder lifts a past retirement age to the current age: 70 now, saved 66, arrives as 70.
    // You: £25,000 / £29,000 / £33,000 a year, with the State Pension (from 67) in it.
    const retired = member({
      currentAge: 70,
      retirementAge: 70,
      statePensionAge: 67,
      incomeAfterTaxByYearGbp: years(100, [70, { lower: 25_000, middle: 29_000, higher: 33_000 }]),
    });

    it("sends alreadyRetired with no retirement age, and no age in the combined block", () => {
      // By hand: the other member (40 now) retires at 67 in 27 years, when you are 97, under your
      // plan to 100. Your income then is the State Pension phase: 25,000 / 29,000 / 33,000. Combined:
      // 25,000 + 12,000 = 37,000; 29,000 + 15,000.75 = 44,000.75; 33,000 + 19,999.80 = 52,999.80.
      const result = combineHouseholdRetirement([retired, other], null);
      expect(result.members[0]).toEqual({
        addedBy: "you",
        retirementAge: null,
        alreadyRetired: true,
        yearlyIncomeAfterTaxGbp: { lower: 25_000, middle: 29_000, higher: 33_000 },
        incomeUnavailable: null,
        includesStatePension: true,
        statePensionYearlyGbp: null,
      });
      expect(result.members[1]).toMatchObject({ retirementAge: 67, alreadyRetired: false });
      expect(result.combined).toEqual({
        fromLaterRetirement: true,
        yearlyIncomeAfterTaxGbp: { lower: 37_000, middle: 44_000.75, higher: 52_999.8 },
      });
      expect(JSON.stringify(result)).not.toMatch(/\b(70|97)\b/);
    });

    it("a retirement age this year counts as already retired; next year does not", () => {
      // 70 now: retiring at 70 is not ahead (alreadyRetired); retiring at 71 is (age 71 sent).
      expect(combineHouseholdRetirement([retired], null).members[0]).toMatchObject({
        retirementAge: null,
        alreadyRetired: true,
      });
      expect(
        combineHouseholdRetirement([{ ...retired, retirementAge: 71 }], null).members[0],
      ).toMatchObject({ retirementAge: 71, alreadyRetired: false });
    });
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
      incomeAfterTaxByYearGbp: years(
        90,
        [62, { lower: 0, middle: 0, higher: 0 }],
        [67, { lower: 11_973, middle: 11_973, higher: 11_973 }],
      ),
      statePensionAge: 67,
      statePensionYearlyGbp: 11_973,
    });
  });

  it("a Scottish taxpayer in 2027/28 (no Scottish rates) reads as tax not worked out", () => {
    // By hand: worked out on 1 May 2027, in the 2027/28 tax year, which has no Scottish rates, so
    // income tax is refused and there is no after-tax figure. 2027 - 1980 = 47 now, retiring at 62
    // with a plan to 90: the plan has not ended at 62, so the only reason is the tax.
    const { plan } = computeRetirementPlan(
      retirementArgsFromRows(
        {
          userProfile: { birthYear: 1980, taxRegion: "SCOTLAND" },
          accounts: [],
          budgetEntries: [],
          retirementPlan: {
            retirementAge: 62,
            planToAge: 90,
            statePensionAge: 67,
            statePensionAnnualForecastGbp: 11_973,
          },
        },
        new Date("2027-05-01T12:00:00Z"),
      ),
    );
    if (!plan) {
      throw new Error("expected a plan");
    }
    const result = combineHouseholdRetirement(
      [householdRetirementMemberFromPlan("other", plan)],
      null,
    );
    expect(result.combined).toBeNull();
    expect(result.members[0]).toMatchObject({
      yearlyIncomeAfterTaxGbp: null,
      incomeUnavailable: "taxNotWorkedOut",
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
      incomeAfterTaxByYearGbp: years(90, [62, { lower: 0, middle: 0, higher: 0 }]),
    });
  });
});
