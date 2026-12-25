// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { PLUS_FOR_TWO_KEY_TERMS, PLUS_KEY_TERMS, PLUS_MOVE_TO_TWO_KEY_TERMS } from "./plusKeyTerms";
import {
  formatPlusPrice,
  isBillingPlan,
  PLUS_PLAN_OPTIONS,
  plusPaidLine,
  plusPriceLine,
} from "./plusPlans";

describe("Flump Plus prices", () => {
  it.each([
    // 499 pence is £4.99; pence shown because there are some.
    ["monthly", "£4.99", "£4.99 a month"],
    // 4,499 pence is £44.99.
    ["annual", "£44.99", "£44.99 a year"],
  ] as const)("%s costs %s, said as %s", (plan, price, line) => {
    expect(formatPlusPrice(plan)).toBe(price);
    expect(plusPriceLine(plan)).toBe(line);
  });

  it("says how each plan is paid, and what a year paid at once saves", () => {
    expect(plusPaidLine("monthly")).toBe("Paid every month");
    // 12 x £4.99 = £59.88, less £44.99 = £14.89.
    expect(plusPaidLine("annual")).toBe("£14.89 less than 12 monthly payments");
    // 12 x £7.49 = £89.88, less £64.99 = £24.89.
    expect(plusPaidLine("annual", 2)).toBe("£24.89 less than 12 monthly payments");
  });

  it("lists monthly then annual, and nothing else", () => {
    expect(PLUS_PLAN_OPTIONS.map((o) => [o.plan, o.label])).toEqual([
      ["monthly", "Monthly"],
      ["annual", "Annual"],
    ]);
  });

  it("each plan's signed key terms quote the price this module holds", () => {
    for (const { plan } of PLUS_PLAN_OPTIONS) {
      expect(PLUS_KEY_TERMS[plan]).toContain(formatPlusPrice(plan));
    }
    expect(PLUS_KEY_TERMS.monthly).toContain("£4.99 a month, paid today");
    expect(PLUS_KEY_TERMS.annual).toContain("£44.99 a year, paid today");
  });

  it("the plan for two costs £7.49 a month or £64.99 a year, as its signed terms say", () => {
    expect(plusPriceLine("monthly", 2)).toBe("£7.49 a month");
    expect(plusPriceLine("annual", 2)).toBe("£64.99 a year");
    for (const { plan } of PLUS_PLAN_OPTIONS) {
      expect(PLUS_FOR_TWO_KEY_TERMS[plan]).toContain(`${plusPriceLine(plan, 2)}, paid today`);
      expect(PLUS_MOVE_TO_TWO_KEY_TERMS[plan]).toContain(`${plusPriceLine(plan, 2)} in place of`);
    }
  });

  it.each([
    ["monthly", true],
    ["annual", true],
    ["lifetime", false],
    ["manual", false],
    ["Monthly", false],
    ["", false],
    [null, false],
    [499, false],
  ])("isBillingPlan(%j) is %s", (value, expected) => {
    expect(isBillingPlan(value)).toBe(expected);
  });
});
