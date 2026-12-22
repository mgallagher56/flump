import { describe, expect, it } from "vite-plus/test";
import type { BudgetEntryItem } from "./ai-context-pack.js";
import type { RawAccount } from "./portfolio.js";
import { buildRetirementPlanInput, retirementBudgetLines } from "./retirement-input.js";
import { calculateTargetFromBudgetLines } from "./retirement.js";

const NOW = new Date("2026-11-17T12:00:00Z");

const entry = (over: Partial<BudgetEntryItem>): BudgetEntryItem => ({
  id: "e",
  category: "expenses",
  name: "Entry",
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

const food = entry({ id: "food", name: "Food", amount: 300 });

const TIMING = { month: "2026-11", retirementYear: null };

describe("retirementBudgetLines", () => {
  it("leaves out income rows and housing rows that are not linked", () => {
    const lines = retirementBudgetLines(
      [
        entry({ id: "pay", category: "income", name: "Salary", amount: 2500, isIncome: true }),
        entry({ id: "rent", category: "housing", name: "Rent", amount: 900 }),
        entry({ id: "mortgage", category: "mortgage", name: "Mortgage", amount: 700 }),
        food,
      ],
      [],
      TIMING,
    );
    expect(lines.map((l) => l.id)).toEqual(["food"]);
  });

  it("leaves out savings rows, whatever the case or spacing of the category", () => {
    const lines = retirementBudgetLines(
      [
        entry({ id: "sav", category: "savings", name: "Saving", amount: 200 }),
        entry({ id: "sav2", category: " Savings ", name: "Pot", amount: 100 }),
        food,
      ],
      [],
      TIMING,
    );
    expect(lines.map((l) => l.id)).toEqual(["food"]);
  });

  it("leaves out a line linked to a savings account, even when filed under another category", () => {
    const accounts: Array<RawAccount> = [
      { id: "isa", name: "Stocks ISA", type: "ISA", balance: 5000, monthlyContribution: 250 },
    ];
    const lines = retirementBudgetLines(
      [entry({ id: "isa-line", name: "ISA", linkKind: "savings", linkAccountId: "isa" }), food],
      accounts,
      TIMING,
    );
    expect(lines.map((l) => l.id)).toEqual(["food"]);
  });

  it("keeps a linked debt line as a spending line at the loan's payment", () => {
    // A sole loan: the £360 payment in full, keyed by the stored row's id.
    const accounts: Array<RawAccount> = [
      { id: "car", name: "Car loan", type: "Loan", balance: -6000, monthlyContribution: 360 },
    ];
    const lines = retirementBudgetLines(
      [
        entry({
          id: "repay",
          category: "debt",
          name: "Car loan",
          linkKind: "debt",
          linkAccountId: "car",
        }),
      ],
      accounts,
      TIMING,
    );
    expect(lines).toEqual([
      {
        id: "repay",
        name: "Car loan",
        category: "debt",
        amount: 360,
        frequency: "monthly",
        isIncome: false,
        ownership: "sole",
        sharePercent: null,
        endsByRetirement: false,
      },
    ]);
  });

  it("leaves out a line that has ended, and keeps one yet to start at its first amount", () => {
    const lines = retirementBudgetLines(
      [
        entry({ id: "old", amount: 50, endMonth: "2026-10" }),
        entry({ id: "last", amount: 60, endMonth: "2026-11" }),
        entry({
          id: "later",
          amount: 70,
          startMonth: "2027-02",
          amountChanges: [{ month: "2027-06", amount: 90 }],
        }),
        entry({ id: "risen", amount: 10, amountChanges: [{ month: "2026-11", amount: 12 }] }),
      ],
      [],
      TIMING,
    );
    expect(lines.map((l) => [l.id, l.amount])).toEqual([
      ["last", 60],
      ["later", 70],
      ["risen", 12],
    ]);
  });
});

describe("buildRetirementPlanInput: target from budget lines", () => {
  const plan = {
    retirementAge: 65,
    planToAge: 85,
    target: { kind: "budget" as const, lineSettings: [] },
  };

  it("counts a line with no saved setting as continuing", () => {
    const result = buildRetirementPlanInput({
      plan,
      birthYear: 1981,
      now: NOW,
      accounts: [],
      budgetEntries: [food],
    });
    if (!result.ok) {
      throw new Error("expected a built input");
    }
    const target = result.input.target;
    if (typeof target !== "object" || target?.kind !== "budget") {
      throw new Error("expected a budget target");
    }
    expect(target.lines.map((l) => [l.id, l.status])).toEqual([["food", "continues"]]);
  });

  it("counts a joint line at the person's share, as the budget does (E34 C1, audit JO-4)", () => {
    // Groceries £520 a month, joint at 50%: £520 x 50% = £260 a month, £260 x 12 = £3,120 a year.
    const result = buildRetirementPlanInput({
      plan,
      birthYear: 1981,
      now: NOW,
      accounts: [],
      budgetEntries: [
        entry({ id: "food", category: "food", amount: 520, ownership: "joint", sharePercent: 50 }),
      ],
    });
    if (!result.ok) {
      throw new Error("expected a built input");
    }
    const target = result.input.target;
    if (typeof target !== "object" || target?.kind !== "budget") {
      throw new Error("expected a budget target");
    }
    const totals = calculateTargetFromBudgetLines(target.lines);
    expect(totals.monthlyAmount).toBe(260);
    expect(totals.yearlyAmount).toBe(3120);
  });

  it("stops a line that has finished by the year retirement starts, whatever its setting", () => {
    // Born 1981 and retiring at 65: retirement starts in 1981 + 65 = 2046. A line whose last month
    // is in 2046 has finished; one ending in January 2047 is still running then.
    const result = buildRetirementPlanInput({
      plan: {
        ...plan,
        target: {
          kind: "budget",
          lineSettings: [
            { budgetEntryId: "ends-2046", status: "continues" },
            { budgetEntryId: "ends-2047", status: "continues" },
          ],
        },
      },
      birthYear: 1981,
      now: NOW,
      accounts: [],
      budgetEntries: [
        entry({ id: "ends-2046", amount: 100, endMonth: "2046-12" }),
        entry({ id: "ends-2047", amount: 100, endMonth: "2047-01" }),
        food,
      ],
    });
    if (!result.ok) {
      throw new Error("expected a built input");
    }
    const target = result.input.target;
    if (typeof target !== "object" || target?.kind !== "budget") {
      throw new Error("expected a budget target");
    }
    expect(target.lines.map((l) => [l.id, l.status])).toEqual([
      ["ends-2046", "stops"],
      ["ends-2047", "continues"],
      ["food", "continues"],
    ]);
  });

  it("has no target when the budget has no line it can count", () => {
    const result = buildRetirementPlanInput({
      plan,
      birthYear: 1981,
      now: NOW,
      accounts: [],
      budgetEntries: [entry({ id: "sav", category: "savings", amount: 200 })],
    });
    if (!result.ok) {
      throw new Error("expected a built input");
    }
    expect(result.input.target).toBeNull();
  });
});
