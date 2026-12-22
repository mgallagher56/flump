import { describe, expect, it } from "vite-plus/test";
import { calculateChildcareCost, getChildcareSupportRules } from "./childcare-support.js";
import type { ChildcareCostInput } from "./childcare-support.js";

/**
 * Expected values are worked out by hand. The cases marked "signed" are fable-decider's, 22 December
 * 2026 (docs/tax-sources/childcare-support.md).
 */
const { rules } = getChildcareSupportRules(new Date("2026-12-22T12:00:00Z"));

const EXAMPLE: ChildcareCostInput = {
  nation: "england",
  hoursPerWeek: 40,
  weeksPerYear: 50,
  hourlyRate: 7,
  fundedHoursPerYear: 1140,
  includeTaxFree: true,
  higherLimit: false,
  includeNiSubsidy: false,
};
const cost = (change: Partial<ChildcareCostInput> = {}) =>
  calculateChildcareCost({ ...EXAMPLE, ...change }, rules);

/** A bill of exactly `yearly` pounds: one hour a week for one week at that rate, nothing funded. */
const billOf = (yearly: number, change: Partial<ChildcareCostInput> = {}) =>
  cost({
    hoursPerWeek: 1,
    weeksPerYear: 1,
    hourlyRate: yearly,
    fundedHoursPerYear: 0,
    ...change,
  });

describe("calculateChildcareCost", () => {
  it("signed (a): the worked example, funded hours then Tax-Free Childcare", () => {
    // 40 x 50 = 2,000 hours x £7 = £14,000. 1,140 x £7 = £7,980 funded, £6,020 left.
    // 20% of £6,020 = £1,204. £6,020 - £1,204 = £4,816, over 12 = £401.33.
    expect(cost()).toEqual({
      hoursPerYear: 2000,
      fundedHoursUsed: 1140,
      fullCost: 14_000,
      fundedValue: 7980,
      niSubsidy: 0,
      taxFreeTopUp: 1204,
      annualCost: 4816,
      monthlyCost: 401.33,
      niSubsidyAtLimit: false,
      taxFreeAtLimit: false,
    });
  });

  it("signed (b): stops at £500 a quarter, or £1,000 with the higher limit", () => {
    // 40 x 52 x £10 = £20,800. 20% is £4,160: over 4 x £500 = £2,000 and 4 x £1,000 = £4,000.
    const full = { weeksPerYear: 52, hourlyRate: 10, fundedHoursPerYear: 0 };
    expect(cost(full)).toMatchObject({
      taxFreeTopUp: 2000,
      annualCost: 18_800,
      monthlyCost: 1566.67,
      taxFreeAtLimit: true,
    });
    expect(cost({ ...full, higherLimit: true })).toMatchObject({
      taxFreeTopUp: 4000,
      annualCost: 16_800,
      monthlyCost: 1400,
      taxFreeAtLimit: true,
    });
  });

  it("signed (c): Northern Ireland takes its 15% off before Tax-Free Childcare", () => {
    // £14,000 - 475 x £7 (£3,325) = £10,675. 15% = £1,601.25, £9,073.75 left. 20% = £1,814.75.
    expect(
      cost({ nation: "northernIreland", fundedHoursPerYear: 475, includeNiSubsidy: true }),
    ).toMatchObject({
      fundedValue: 3325,
      niSubsidy: 1601.25,
      taxFreeTopUp: 1814.75,
      annualCost: 7259,
      monthlyCost: 604.92,
      niSubsidyAtLimit: false,
      taxFreeAtLimit: false,
    });
  });

  it("signed (d): both Northern Ireland limits are reached", () => {
    // 50 x 52 x £9 = £23,400. 15% = £3,510, held at 12 x £203 = £2,436. £20,964 left.
    // 20% = £4,192.80, held at £2,000. £18,964.
    expect(
      cost({
        nation: "northernIreland",
        hoursPerWeek: 50,
        weeksPerYear: 52,
        hourlyRate: 9,
        fundedHoursPerYear: 0,
        includeNiSubsidy: true,
      }),
    ).toMatchObject({
      niSubsidy: 2436,
      taxFreeTopUp: 2000,
      annualCost: 18_964,
      monthlyCost: 1580.33,
      niSubsidyAtLimit: true,
      taxFreeAtLimit: true,
    });
  });

  it.each([
    // 20% of £2,500 a quarter is exactly £500, so £10,000 a year is the edge.
    [9999, false, 1999.8, false],
    [10_000, false, 2000, false],
    [10_001, false, 2000, true],
    [19_999, true, 3999.8, false],
    [20_000, true, 4000, false],
    [20_001, true, 4000, true],
  ])(
    "the quarterly limit on a bill of £%i (higher limit %s)",
    (bill, higherLimit, taxFreeTopUp, taxFreeAtLimit) => {
      expect(billOf(bill, { higherLimit })).toMatchObject({ taxFreeTopUp, taxFreeAtLimit });
    },
  );

  it.each([
    // 15% of £16,240 is exactly £2,436 (12 x £203); 15% of £32,480 is £4,872 (12 x £406).
    [16_239, false, 2435.85, false],
    [16_240, false, 2436, false],
    [16_241, false, 2436, true],
    [32_479, true, 4871.85, false],
    [32_480, true, 4872, false],
    [32_481, true, 4872, true],
  ])(
    "the Northern Ireland monthly limit on a bill of £%i (higher limit %s)",
    (bill, higherLimit, niSubsidy, niSubsidyAtLimit) => {
      expect(
        billOf(bill, { nation: "northernIreland", includeNiSubsidy: true, higherLimit }),
      ).toMatchObject({ niSubsidy, niSubsidyAtLimit });
    },
  );

  it("leaves the subsidy out in another nation, and without Tax-Free Childcare", () => {
    expect(billOf(8000, { nation: "wales", includeNiSubsidy: true }).niSubsidy).toBe(0);
    expect(
      billOf(8000, {
        nation: "northernIreland",
        includeNiSubsidy: true,
        includeTaxFree: false,
      }),
    ).toMatchObject({ niSubsidy: 0, taxFreeTopUp: 0, annualCost: 8000, niSubsidyAtLimit: false });
  });

  it("without Tax-Free Childcare the cost after funded hours is the whole cost", () => {
    expect(cost({ includeTaxFree: false })).toMatchObject({
      taxFreeTopUp: 0,
      annualCost: 6020,
      taxFreeAtLimit: false,
    });
  });

  it("takes off no more funded hours than are used", () => {
    // 20 x 38 = 760 hours, fewer than the 1,140 funded.
    expect(cost({ hoursPerWeek: 20, weeksPerYear: 38 })).toMatchObject({
      hoursPerYear: 760,
      fundedHoursUsed: 760,
      fundedValue: 5320,
      taxFreeTopUp: 0,
      annualCost: 0,
      monthlyCost: 0,
    });
  });
});

describe("getChildcareSupportRules", () => {
  it("holds the 2026/27 funded hours of each nation", () => {
    // 30 x 38, 1,140 a year, 30 x 48, 22.5 x 38; the smaller amounts 15 x 38 and 12.5 x 38.
    expect(rules.fundedHours).toEqual({
      england: 1140,
      scotland: 1140,
      wales: 1440,
      northernIreland: 855,
    });
    expect(rules.smallerFundedHours).toEqual({ england: 570, northernIreland: 475 });
  });

  it("is current up to 5 April 2027 and says it is out of date from 6 April", () => {
    expect(getChildcareSupportRules(new Date("2027-04-05T12:00:00Z"))).toMatchObject({
      calendarYear: "2026/27",
      rulesYear: "2026/27",
      isFallback: false,
    });
    expect(getChildcareSupportRules(new Date("2027-04-06T12:00:00Z"))).toMatchObject({
      calendarYear: "2027/28",
      rulesYear: "2026/27",
      isFallback: true,
    });
  });
});
