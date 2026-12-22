import { describe, expect, it } from "vite-plus/test";
import {
  childcareBudgetAmount,
  CHILDCARE_EXAMPLE,
  CHILDCARE_LIMITS,
  childcareFundedStart,
  childcareTool,
} from "./calculator-tools-childcare.js";
import type { ChildcareToolInput } from "./calculator-tools-childcare.js";

const NOW = new Date("2026-12-22T12:00:00Z");
const tool = (change: Partial<ChildcareToolInput> = {}) =>
  childcareTool({ ...CHILDCARE_EXAMPLE, ...change }, NOW);

describe("childcareTool", () => {
  it("starts from the worked example: £4,816 a year, £401.33 a month", () => {
    expect(tool()).toMatchObject({ annualCost: 4816, monthlyCost: 401.33, outcome: "cost" });
    expect(tool().context.rulesYear).toBe("2026/27");
  });

  it.each(["hoursPerWeek", "weeksPerYear", "hourlyRate"] as const)(
    "reads a blank or negative %s as 0 and says nothing is entered",
    (key) => {
      expect(tool({ [key]: null })).toMatchObject({ annualCost: 0, outcome: "nothingEntered" });
      expect(tool({ [key]: -5 })).toMatchObject({ annualCost: 0, outcome: "nothingEntered" });
    },
  );

  it("reads blank funded hours as none", () => {
    // 20% of £14,000 is £2,800, held at £2,000.
    expect(tool({ fundedHoursPerYear: null })).toMatchObject({ annualCost: 12_000 });
  });

  it("tells hours that are all funded from hours with a cost", () => {
    expect(tool({ fundedHoursPerYear: 2000 }).outcome).toBe("fullyFunded");
    expect(tool({ fundedHoursPerYear: 1999 }).outcome).toBe("cost");
  });

  it("offers the higher limit only with Tax-Free Childcare", () => {
    expect(tool()).toMatchObject({ showHigherLimit: true, showTaxFreeRow: true });
    expect(tool({ includeTaxFree: false })).toMatchObject({
      showHigherLimit: false,
      showTaxFreeRow: false,
    });
  });

  it("offers the subsidy only in Northern Ireland with Tax-Free Childcare", () => {
    expect(tool()).toMatchObject({ showNiSubsidy: false, showNiSubsidyRow: false });
    const ni = { nation: "northernIreland" } as const;
    expect(tool(ni)).toMatchObject({ showNiSubsidy: true, showNiSubsidyRow: true });
    expect(tool({ ...ni, includeNiSubsidy: false })).toMatchObject({
      showNiSubsidy: true,
      showNiSubsidyRow: false,
      niSubsidy: 0,
    });
    expect(tool({ ...ni, includeTaxFree: false })).toMatchObject({
      showNiSubsidy: false,
      showNiSubsidyRow: false,
    });
  });
});

describe("the tool's starting values and limits", () => {
  it("starts a nation from its larger published hours, inside the field's limit", () => {
    expect(childcareFundedStart("england", NOW)).toBe(CHILDCARE_EXAMPLE.fundedHoursPerYear);
    expect(childcareFundedStart("scotland", NOW)).toBe(1140);
    expect(childcareFundedStart("wales", NOW)).toBe(1440);
    expect(childcareFundedStart("northernIreland", NOW)).toBe(855);
    expect(CHILDCARE_LIMITS.fundedHoursPerYear).toEqual({ min: 0, max: 1560, step: 5 });
  });
});

describe("what Add to budget hands over", () => {
  it("is the cost a month in whole pounds, and nothing when there is no cost", () => {
    expect(childcareBudgetAmount({ ...tool(), monthlyCost: 401.33 })).toBe(401);
    expect(childcareBudgetAmount({ ...tool(), monthlyCost: 0.5 })).toBe(1);
    expect(childcareBudgetAmount({ ...tool(), monthlyCost: 0.49 })).toBeNull();
    expect(childcareBudgetAmount(tool({ hoursPerWeek: 0 }))).toBeNull();
  });
});
