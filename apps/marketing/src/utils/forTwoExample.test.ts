// @vitest-environment node
import { combineHouseholdBudget, householdOwnBudgetLines } from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { EXAMPLE_TILE_PARTS, EXAMPLE_TWO, EXAMPLE_TWO_PARTS } from "./forTwoExample";
import type { SharedCost } from "./forTwoExample";

const NOW = new Date("2026-12-15T12:00:00Z");

/** One person's saved rows: a joint cost is saved whole, at half each. */
const member = (addedBy: "you" | "other", name: SharedCost["addedBy"], savings: number) => {
  const accounts = [{ id: `saver-${name}`, name: "Savings", type: "Savings", balance: savings }];
  const budgetEntries = EXAMPLE_TWO.costs
    .filter((cost) => cost.addedBy === name)
    .map((cost) => ({
      id: cost.id,
      name: cost.name,
      category: cost.category.toLowerCase(),
      amount: cost.joint ? cost.monthly * 2 : cost.monthly,
      frequency: "monthly",
      isIncome: false,
      isEssential: true,
      ownership: cost.joint ? "joint" : "sole",
      sharePercent: cost.joint ? 50 : null,
    }));
  return {
    addedBy,
    accounts,
    lines: householdOwnBudgetLines({ profile: null, accounts, budgetEntries }, NOW, "GBP"),
  };
};

describe("the example budget for two agrees with what the app works out", () => {
  const budget = combineHouseholdBudget([
    member("you", "Alex", 3000),
    member("other", "Sam", 1200),
  ]);

  it("shows each cost at the share of the person who added it", () => {
    // Rent 950 and energy 120, half each: 475 and 60 for both.
    expect(
      budget.lines.map(({ line, name, joint, monthly }) => [line, name, joint, monthly]),
    ).toEqual(
      ["rent-a", "energy-a", "broadband", "rent-s", "energy-s", "groceries"].map((id) => {
        const cost = EXAMPLE_TWO.costs.find((c) => c.id === id);
        return [id, cost?.name, cost?.joint, cost?.monthly];
      }),
    );
  });

  it("adds them to one total", () => {
    // 475 + 475 + 60 + 60 + 30 + 300 = 1,400.
    expect(EXAMPLE_TWO.total).toBe(1400);
    expect(budget.totalMonthly).toBe(EXAMPLE_TWO.total);
  });

  it("cuts both bars into what each category comes to", () => {
    // Housing 475 x 2 = 950; food 300; bills 60 x 2 + 30 = 150. The app lists the largest first.
    expect(budget.categories).toEqual([
      { category: "housing", monthly: 950 },
      { category: "food", monthly: 300 },
      { category: "bills", monthly: 150 },
    ]);
    const amounts = new Map(budget.categories.map((c) => [c.category, c.monthly]));
    for (const parts of [EXAMPLE_TWO_PARTS, EXAMPLE_TILE_PARTS]) {
      expect(parts.map((part) => part.amount)).toEqual([950, 150, 300]);
      expect(parts.map((part) => amounts.get(part.id))).toEqual([950, 150, 300]);
    }
  });

  it("covers the essential costs for the months shown", () => {
    // 3,000 + 1,200 = 4,200, and 4,200 / 1,400 = 3 months.
    const { months, moneyToDrawOn, essentials } = EXAMPLE_TWO.breathingRoom;
    expect([months, moneyToDrawOn, essentials]).toEqual([3, 4200, 1400]);
    expect(budget.breathingRoom).toMatchObject({
      months,
      moneyToDrawOn,
      monthlyEssentials: essentials,
    });
  });
});
