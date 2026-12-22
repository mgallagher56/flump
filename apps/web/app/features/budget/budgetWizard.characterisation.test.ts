// @vitest-environment node
import {
  budgetEntryFromRow,
  budgetRowMonthly,
  figureKnown,
  figureUnknown,
  withLinkedBudgetRows,
} from "@flump/finance-engine";
import { describe, expect, it } from "vite-plus/test";
import { hasCommonEntry, isSameCommonEntry } from "./commonEntries";
import { missingWizardCommonItems, WIZARD_COMMON_ITEMS } from "./wizardCommonItems";

describe("budget wizard characterisation (before engine extraction)", () => {
  it("matches common entries by category and synonym groups, ignoring non-synonyms", () => {
    expect(
      isSameCommonEntry(
        { name: "Gas & Electricity", category: "bills", isIncome: false },
        { name: "Gas and electricity", category: "bills", isIncome: false },
      ),
    ).toBe(true);
    expect(
      isSameCommonEntry(
        { name: "Rent Payment", category: "housing", isIncome: false },
        { name: "Rent / Mortgage", category: "housing", isIncome: false },
      ),
    ).toBe(true);
    expect(
      isSameCommonEntry(
        { name: "Rent for parking", category: "housing", isIncome: false },
        { name: "Rent / Mortgage", category: "housing", isIncome: false },
      ),
    ).toBe(false);
    expect(
      hasCommonEntry([{ name: "Monthly Take-Home Income", category: "other", isIncome: true }], {
        name: "Take-home pay",
        category: "income",
        isIncome: true,
      }),
    ).toBe(true);
  });

  it("returns only missing wizard common items", () => {
    expect(missingWizardCommonItems([])).toHaveLength(WIZARD_COMMON_ITEMS.length);
    const missing = missingWizardCommonItems([
      { name: "Rent Payment", category: "housing", isIncome: false },
      { name: "Energy", category: "bills", isIncome: false },
      { name: "Food", category: "expenses", isIncome: false },
    ]);
    expect(missing.map((m) => m.label)).toEqual(["Council tax", "Water", "Broadband"]);
  });

  it("computes wizard summary totals with linked take-home, linked housing, and notSet", () => {
    const entries = [
      {
        id: "rent-1",
        category: "housing",
        name: "Rent",
        amount: 0,
        frequency: "monthly",
        isIncome: false,
        isEssential: true,
        linkKind: "housing" as const,
      },
      {
        id: "food-1",
        category: "expenses",
        name: "Food",
        amount: 300,
        frequency: "monthly",
        isIncome: false,
        isEssential: false,
      },
    ];
    const resolved = withLinkedBudgetRows(
      entries.map((e, i) => budgetEntryFromRow(e, i)),
      {
        takeHome: figureKnown({ monthly: 2400 }),
        housing: { kind: "rent", monthly: 950, paymentEstimated: false },
        accounts: null,
        month: "2026-12",
      },
    ).rows;
    const linkNotSet = resolved.some((r) => r.notSet);
    const totalIncome = linkNotSet
      ? null
      : resolved.filter((r) => r.isIncome).reduce((s, r) => s + budgetRowMonthly(r), 0);
    const totalExpenses = linkNotSet
      ? null
      : resolved.filter((r) => !r.isIncome).reduce((s, r) => s + budgetRowMonthly(r), 0);
    expect(totalIncome).toBe(2400);
    expect(totalExpenses).toBe(1250);

    const notSetResolved = withLinkedBudgetRows(
      [
        budgetEntryFromRow(
          {
            id: "inc-1",
            category: "income",
            name: "Pay",
            amount: 0,
            frequency: "monthly",
            isIncome: true,
            linkKind: "take_home",
          },
          0,
        ),
      ],
      {
        takeHome: figureUnknown(["annualSalary"], "not-set"),
        housing: null,
        accounts: null,
        month: "2026-12",
      },
    ).rows;
    expect(notSetResolved.some((r) => r.notSet)).toBe(true);
  });
});
