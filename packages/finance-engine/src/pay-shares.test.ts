import { describe, expect, it } from "vite-plus/test";
import { selectPayPage } from "./pay-page.js";
import { selectPayShares } from "./pay-shares.js";
import { drawnParts, shareOfTotal } from "./share-of-total.js";

const shares = (
  annualSalary: number,
  over: Partial<Parameters<typeof selectPayPage>[0]["profile"]> = {},
) => {
  const { state } = selectPayPage({
    profile: {
      employmentType: "employed",
      pensionPercent: 5,
      isSalarySacrifice: false,
      taxRegion: "ENGLAND",
      annualSalary,
      ...over,
    },
    annualSalary,
    taxYear: "2026/27",
  });
  if (state.kind !== "workedOut") {
    throw new Error(`not worked out: ${state.kind}`);
  }
  return selectPayShares(state);
};

describe("selectPayShares", () => {
  it("splits a month's pay into what is kept and what comes off", () => {
    // £42,000, 5% pension, Plan 2: £3,500 a month is 2,579 kept, 455 Income Tax, 196 National
    // Insurance, 175 pension and 95 student loan (the engine's own monthly parts).
    const bar = shares(42_000, { studentLoanPlans: ["PLAN_2"] });
    expect(bar.map(({ part, amount, share }) => [part, amount, share])).toEqual([
      ["takeHome", 2579, "74%"],
      ["incomeTax", 455, "13%"],
      ["nationalInsurance", 196, "6%"],
      ["pension", 175, "5%"],
      ["studentLoan", 95, "3%"],
    ]);
    expect(bar[0]?.start).toBe(0);
    expect(bar[0]?.end).toBeCloseTo(2579 / 3500, 10);
    expect(bar.at(-1)?.end).toBe(1);
    expect(bar.every(({ working }) => working === null)).toBe(true);
  });

  it("explains a part with a working of its own", () => {
    const pension = shares(32_000).find(({ part }) => part === "pension");
    expect(pension?.working).toMatchObject({ figureLabel: "pension", total: pension?.amount });

    const taxOnly = shares(32_000, { pensionPercent: 0 });
    expect(taxOnly.map(({ part, working }) => [part, working?.figureLabel ?? null])).toEqual([
      ["takeHome", null],
      ["incomeTax", "Income Tax"],
      ["nationalInsurance", "National Insurance"],
    ]);
  });

  it("leaves out a part of £0", () => {
    // £12,000 is under the £12,570 allowance and the National Insurance threshold.
    expect(shares(12_000).map(({ part }) => part)).toEqual(["takeHome", "pension"]);
  });
});

describe("shareOfTotal and drawnParts", () => {
  it("never says 0% or 100% of a part", () => {
    expect(shareOfTotal(1, 200)?.label).toBe("1%");
    expect(shareOfTotal(1, 1000)?.label).toBe("<1%");
    expect(shareOfTotal(999, 1000)?.label).toBe(">99%");
    expect(shareOfTotal(0, 1000)).toBeNull();
    expect(shareOfTotal(5, null)).toBeNull();
  });

  it("draws a sliver wide enough to see", () => {
    // 1 of 1,000 is drawn as 1.5% beside 99.9%: 0.999 / 1.014.
    expect(drawnParts([999, 1])).toEqual([0.999 / 1.014, 1]);
  });
});
