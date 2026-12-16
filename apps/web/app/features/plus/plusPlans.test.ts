// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { PLUS_KEY_TERMS } from "./plusCopy";
import { formatPlusPrice, isBillingPlan, PLUS_PLAN_OPTIONS, plusPriceLine } from "./plusPlans";

describe("Flump Plus prices", () => {
  it.each([
    // 499 pence is £4.99; pence shown because there are some.
    ["monthly", "£4.99", "£4.99 a month"],
    // 4,499 pence is £44.99.
    ["annual", "£44.99", "£44.99 a year"],
    // 14,900 pence is £149 exactly: whole pounds, no ".00".
    ["lifetime", "£149", "£149 once"],
  ] as const)("%s costs %s, said as %s", (plan, price, line) => {
    expect(formatPlusPrice(plan)).toBe(price);
    expect(plusPriceLine(plan)).toBe(line);
  });

  it("lists monthly, annual and lifetime in that order", () => {
    expect(PLUS_PLAN_OPTIONS.map((o) => [o.plan, o.label])).toEqual([
      ["monthly", "Monthly"],
      ["annual", "Annual"],
      ["lifetime", "Lifetime"],
    ]);
  });

  it("each plan's signed key terms quote the price this module holds", () => {
    for (const { plan } of PLUS_PLAN_OPTIONS) {
      expect(PLUS_KEY_TERMS[plan]).toContain(formatPlusPrice(plan));
    }
    expect(PLUS_KEY_TERMS.monthly).toContain("£4.99 a month, paid today");
    expect(PLUS_KEY_TERMS.annual).toContain("£44.99 a year, paid today");
    expect(PLUS_KEY_TERMS.lifetime).toContain("£149, paid once today");
  });

  it.each([
    ["monthly", true],
    ["annual", true],
    ["lifetime", true],
    ["manual", false],
    ["Monthly", false],
    ["", false],
    [null, false],
    [499, false],
  ])("isBillingPlan(%j) is %s", (value, expected) => {
    expect(isBillingPlan(value)).toBe(expected);
  });
});
