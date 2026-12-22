// @vitest-environment node
import { describe, expect, it } from "vite-plus/test";
import {
  buildWizardCommonEntryPayload,
  CHILD_COST_ITEMS,
  childcareBudgetPlan,
  hasCommonEntry,
  isSameCommonEntry,
  missingChildCostItems,
  missingWizardCommonItems,
  selectBudgetWizardTotals,
  selectWizardAccountChoices,
  WIZARD_COMMON_ITEMS,
  wizardCommonItems,
  wizardCommonItemsInWords,
} from "./budget-wizard.js";
import { PortfolioSnapshot } from "./portfolio.js";

describe("budget-wizard helpers", () => {
  it("deduplicates common items by synonym group within the same category", () => {
    expect(
      isSameCommonEntry(
        { name: "Rent / Mortgage", category: "housing", isIncome: false },
        { name: "Rent Payment", category: "housing", isIncome: false },
      ),
    ).toBe(true);
    expect(
      isSameCommonEntry(
        { name: "Council tax bill", category: "bills", isIncome: false },
        { name: "Council Tax", category: "bills", isIncome: false },
      ),
    ).toBe(true);
    expect(
      hasCommonEntry([{ name: "Food shopping", category: "expenses", isIncome: false }], {
        name: "Groceries",
        category: "expenses",
        isIncome: false,
      }),
    ).toBe(true);

    const missing = missingWizardCommonItems([
      { name: "Mortgage Payment", category: "housing", isIncome: false },
      { name: "Energy", category: "bills", isIncome: false },
      { name: "Wi-Fi", category: "bills", isIncome: false },
    ]);
    expect(missing.map((m) => m.label)).toEqual(["Council tax", "Water", "Groceries"]);
  });

  it("links housing common item when housingPayment exists and no linked housing entry is saved", () => {
    const housingItem = WIZARD_COMMON_ITEMS[0];
    if (!housingItem) {
      throw new Error("expected housing common item");
    }
    expect(
      buildWizardCommonEntryPayload(
        housingItem,
        { kind: "rent", monthly: 950, paymentEstimated: false },
        [],
      ),
    ).toMatchObject({
      name: "Rent",
      category: "housing",
      amount: 0,
      isEssential: true,
      linkKind: "housing",
    });

    // When a linked housing entry already exists, do not add a second linked housing row.
    expect(
      buildWizardCommonEntryPayload(
        housingItem,
        { kind: "rent", monthly: 950, paymentEstimated: false },
        [{ linkKind: "housing" }],
      ).linkKind,
    ).toBeUndefined();
  });

  it("computes wizard summary totals and linkable account choices by hand", () => {
    // By hand: takeHome = 2,600 (auto-added since no income entry), linked rent = 950, bills = 150
    //   totalIncome = 2,600, totalExpenses = 950 + 150 = 1,100, surplus = 1,500
    const totals = selectBudgetWizardTotals(
      [
        {
          id: "h1",
          category: "housing",
          name: "Rent",
          amount: 0,
          frequency: "monthly",
          isIncome: false,
          isEssential: true,
          linkKind: "housing",
        },
        {
          id: "b1",
          category: "bills",
          name: "Council Tax",
          amount: 150,
          frequency: "monthly",
          isIncome: false,
          isEssential: true,
        },
      ],
      {
        monthlyTakeHome: 2600,
        housingPayment: { kind: "rent", monthly: 950, paymentEstimated: false },
        accounts: null,
        month: "2026-12",
      },
    );
    expect(totals.totalIncome).toBe(2600);
    expect(totals.totalExpenses).toBe(1100);
    expect(totals.surplus).toBe(1500);
    expect(totals.takeHomeInBudget).toBe(true);
    expect(totals.takeHomeLinked).toBe(false);

    const snapshot = new PortfolioSnapshot(
      [
        { id: "s1", name: "ISA", type: "Saving", balance: 4000, monthlyContribution: 250 },
        {
          id: "s2",
          name: "Already linked",
          type: "Saving",
          balance: 1000,
          monthlyContribution: 100,
        },
        {
          id: "d1",
          name: "Barclaycard",
          type: "Credit Card",
          balance: 800,
          monthlyContribution: 40,
        },
      ],
      [],
    );
    expect(selectWizardAccountChoices("savings", snapshot, [{ linkAccountId: "s2" }])).toEqual([
      { id: "s1", name: "ISA", monthly: 250 },
    ]);
    expect(selectWizardAccountChoices("debt", snapshot, [])).toEqual([
      { id: "d1", name: "Barclaycard", monthly: 40 },
    ]);
  });

  it("has the take-home pay in the budget while the only income entry has yet to start", () => {
    const entries = [
      { id: "new", name: "New job", amount: 3000, isIncome: true, startMonth: "2027-04" },
    ];
    const totals = (month: string) =>
      selectBudgetWizardTotals(entries, {
        monthlyTakeHome: 2600,
        housingPayment: null,
        accounts: null,
        month,
      });
    expect(totals("2027-03")).toMatchObject({ takeHomeInBudget: true, totalIncome: 2600 });
    expect(totals("2027-04")).toMatchObject({ takeHomeInBudget: false, totalIncome: 3000 });
  });
});

describe("common items by country", () => {
  it("offers council tax under UK rules only, and says exactly what it offers", () => {
    expect(wizardCommonItems(true)).toEqual(WIZARD_COMMON_ITEMS);
    expect(wizardCommonItems(false).map((item) => item.entry.name)).toEqual([
      "Rent / Mortgage",
      "Gas & Electricity",
      "Water",
      "Broadband",
      "Groceries",
    ]);
    expect(wizardCommonItemsInWords(true)).toBe(
      "Rent or mortgage, council tax, gas and electricity, water, broadband and groceries",
    );
    expect(wizardCommonItemsInWords(false)).toBe(
      "Rent or mortgage, gas and electricity, water, broadband and groceries",
    );
  });

  it("never counts council tax as missing outside the UK", () => {
    expect(missingWizardCommonItems([]).map((m) => m.label)).toContain("Council tax");
    expect(missingWizardCommonItems([], false).map((m) => m.label)).not.toContain("Council tax");
  });
});

const labels = (items: ReadonlyArray<{ label: string }>) => items.map((item) => item.label);

describe("costs for children", () => {
  it("offers seven costs under Children, each with no amount, and uniform by the year", () => {
    expect(
      CHILD_COST_ITEMS.map(({ label, entry }) => [label, entry.isEssential, entry.frequency]),
    ).toEqual([
      ["Childcare or nursery", true, "monthly"],
      ["After-school club", false, "monthly"],
      ["School meals", true, "monthly"],
      ["School uniform", false, "annual"],
      ["Children's activities", false, "monthly"],
      ["Pocket money", false, "monthly"],
      ["Child maintenance", true, "monthly"],
    ]);
    for (const { label, entry } of CHILD_COST_ITEMS) {
      expect(entry).toMatchObject({
        name: label,
        category: "children",
        amount: 0,
        isIncome: false,
      });
    }
  });

  it("is never part of the common entries", () => {
    expect(WIZARD_COMMON_ITEMS.map((item) => item.entry.category)).not.toContain("children");
  });

  it("offers all of them to a budget with none", () => {
    expect(missingChildCostItems([])).toEqual(CHILD_COST_ITEMS);
  });

  it("leaves out a cost the budget has, under any spending category and any of its names", () => {
    expect(
      labels(
        missingChildCostItems([
          { name: "Nursery", category: "expenses" },
          { name: "School dinners", category: "Bills" },
          { name: "pocket money", category: "children" },
          { name: "Groceries", category: "expenses" },
        ]),
      ),
    ).toEqual([
      "After-school club",
      "School uniform",
      "Children's activities",
      "Child maintenance",
    ]);
  });

  it("still offers child maintenance paid when child maintenance comes in", () => {
    const comingIn = [
      { name: "Child maintenance", category: "income" },
      { name: "Child maintenance", category: "children", isIncome: true },
    ];
    expect(labels(missingChildCostItems(comingIn))).toContain("Child maintenance");
    expect(
      labels(missingChildCostItems([{ name: "Child maintenance", category: "children" }])),
    ).not.toContain("Child maintenance");
  });

  it("counts a twelfth of the yearly uniform cost in the monthly total", () => {
    const nursery = CHILD_COST_ITEMS[0]?.entry;
    const uniform = CHILD_COST_ITEMS[3]?.entry;
    // Nursery £850 a month + uniform £180 a year (£15 a month) = £865 a month.
    expect(
      selectBudgetWizardTotals(
        [
          { ...nursery, id: "nursery", amount: 850 },
          { ...uniform, id: "uniform", amount: 180 },
        ],
        { monthlyTakeHome: null, housingPayment: null, accounts: null, month: "2026-12" },
      ).totalExpenses,
    ).toBe(865);
  });
});

describe("where a childcare estimate goes in a budget", () => {
  const MONTH = "2026-12";
  const nursery = { id: "n", name: "Nursery", category: "expenses", amount: 0, isIncome: false };

  it("adds the childcare line of Costs for children to a budget with none", () => {
    expect(
      childcareBudgetPlan(
        [
          { name: "Groceries", category: "expenses", amount: 0 },
          { name: "Childcare", category: "income", amount: 0, isIncome: true },
          { name: "Childcare", category: "savings", amount: 0, linkKind: "savings" },
        ],
        MONTH,
      ),
    ).toEqual({ fill: null, entry: CHILD_COST_ITEMS[0]?.entry, alreadyMonthly: 0 });
  });

  it("fills a childcare line that has no amount yet, under any spending category", () => {
    const other = { ...nursery, id: "o", name: "Childminder", amount: 300 };
    expect(childcareBudgetPlan([other, nursery], MONTH)).toMatchObject({
      fill: nursery,
      alreadyMonthly: 0,
    });
  });

  it("leaves a joint line alone, as only a share of it counts", () => {
    const joint = { ...nursery, ownership: "joint", sharePercent: 50 };
    expect(childcareBudgetPlan([joint], MONTH)).toMatchObject({ fill: null, alreadyMonthly: 0 });
    // Half of £500 a month.
    expect(childcareBudgetPlan([{ ...joint, amount: 500 }], MONTH).alreadyMonthly).toBe(250);
  });

  it("never writes over an amount, and says what is there a month", () => {
    const rows = [
      { ...nursery, amount: 300 },
      { ...nursery, id: "y", name: "Childcare", amount: 1200, frequency: "annual" },
    ];
    // £300 a month + £1,200 a year (£100 a month).
    expect(childcareBudgetPlan(rows, MONTH)).toMatchObject({ fill: null, alreadyMonthly: 400 });
  });

  it.each([
    { startMonth: "2027-01" },
    { endMonth: "2027-06" },
    { amountChanges: [{ month: "2027-01", amount: 200 }] },
  ])("leaves a line with dates alone, as the form does not show them: %o", (dates) => {
    expect(childcareBudgetPlan([{ ...nursery, ...dates }], MONTH).fill).toBeNull();
  });

  it("counts what is there in the month: not an ended line, and a changed amount from its month", () => {
    const rows = [
      { ...nursery, amount: 300, endMonth: "2026-11" },
      { ...nursery, id: "c", amount: 100, amountChanges: [{ month: "2026-12", amount: 250 }] },
    ];
    expect(childcareBudgetPlan(rows, MONTH).alreadyMonthly).toBe(250);
  });
});
