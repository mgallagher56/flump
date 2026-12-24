// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import { budgetGroupKey, budgetRingSlices, groupBudgetCategories } from "./budget-ring.js";

const rank = (category: string, total: number, notSet = false) => ({
  category,
  total,
  count: 1,
  notSet,
});

const group = (key: "housing" | "bills" | "other", total: number, notSet = false) => ({
  key,
  total,
  notSet,
});

describe("budgetGroupKey", () => {
  it.each([
    ["housing", "housing"],
    ["debt", "debt"],
    ["bills", "bills"],
    ["expenses", "expenses"],
    ["pets", "other"],
    ["other", "other"],
  ])("puts %s in %s", (category, key) => {
    expect(budgetGroupKey(category)).toBe(key);
  });
});

describe("groupBudgetCategories", () => {
  it("keeps the slice order whatever the amounts, puts custom categories in Other and savings apart", () => {
    const { spending, savings } = groupBudgetCategories([
      rank("car", 90),
      rank("expenses", 480),
      rank("savings", 250),
      rank("pets", 40),
      rank("housing", 5),
      rank("bills", 340),
      rank("debt", 235),
    ]);
    // Other: 90 + 40 = 130.
    expect(spending.map((g) => [g.key, g.total, g.rows.map((r) => r.category)])).toEqual([
      ["housing", 5, ["housing"]],
      ["debt", 235, ["debt"]],
      ["bills", 340, ["bills"]],
      ["expenses", 480, ["expenses"]],
      ["other", 130, ["car", "pets"]],
    ]);
    expect(savings?.total).toBe(250);
  });

  it("leaves out groups with no rows, and marks a group with a line that is not set", () => {
    const { spending, savings } = groupBudgetCategories([rank("car", 90), rank("pets", 0, true)]);
    expect(spending.map((g) => [g.key, g.notSet])).toEqual([["other", true]]);
    expect(savings).toBeNull();
    expect(groupBudgetCategories([rank("bills", 1)]).spending[0]?.notSet).toBe(false);
  });
});

describe("budgetRingSlices", () => {
  it("gives each group its share of the ring, one after another from the top", () => {
    // 500 + 300 + 200 = 1,000: 0 to 0.5, 0.5 to 0.8, 0.8 to 1.
    const slices = budgetRingSlices(
      [group("housing", 500), group("bills", 300), group("other", 200)],
      1000,
    );
    expect(slices?.map((s) => [s.key, s.monthly, s.share.label])).toEqual([
      ["housing", 500, "50%"],
      ["bills", 300, "30%"],
      ["other", 200, "20%"],
    ]);
    expect(slices?.map((s) => s.start)).toEqual([0, 0.5, 0.8]);
    expect(slices?.map((s) => s.end)).toEqual([0.5, 0.8, 1]);
  });

  it("keeps a tiny slice wide enough to see", () => {
    // 1 of 1,000 is 0.001 of the ring, raised to 0.015; the whole is then 0.999 + 0.015 = 1.014.
    const slices = budgetRingSlices([group("housing", 999), group("bills", 1)], 1000);
    expect(slices?.[0]?.end).toBeCloseTo(0.999 / 1.014, 9);
    expect(slices?.[1]?.end).toBe(1);
    expect(slices?.[1]?.share.label).toBe("<1%");
  });

  it("draws no slice for a group with no amount", () => {
    const slices = budgetRingSlices(
      [group("housing", 300), group("bills", 0), group("other", 100)],
      400,
    );
    expect(slices?.map((s) => s.key)).toEqual(["housing", "other"]);
  });

  it.each([
    ["one group", [group("housing", 500)], 500],
    ["two groups, one with nothing in it", [group("housing", 500), group("bills", 0)], 500],
    ["going out unknown", [group("housing", 500), group("bills", 300)], null],
    ["a line not set", [group("housing", 500), group("bills", 300, true)], 800],
  ])("is no ring with %s", (_name, spending, goingOut) => {
    expect(budgetRingSlices(spending, goingOut)).toBeNull();
  });
});
