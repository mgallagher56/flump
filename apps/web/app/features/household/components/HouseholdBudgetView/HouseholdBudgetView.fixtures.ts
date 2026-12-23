import type { HouseholdBudgetResponse } from "@flump/api-contract";

/**
 * The worked example signed 22 December 2026 (docs/audit/plans/E34-C5-plan.md section 6), as the
 * backend sends it to person A. For stories and tests only.
 */
export const SIGNED_EXAMPLE: HouseholdBudgetResponse = {
  lines: [
    {
      line: "housing",
      name: "Rent",
      category: "housing",
      joint: true,
      monthly: 600,
      addedBy: "you",
    },
    {
      line: "11111111-1111-4111-8111-111111111111",
      name: "Council tax",
      category: "bills",
      joint: true,
      monthly: 90,
      addedBy: "you",
    },
    {
      line: "22222222-2222-4222-8222-222222222222",
      name: "Gym",
      category: "expenses",
      joint: false,
      monthly: 40,
      addedBy: "you",
    },
    {
      line: "33333333-3333-4333-8333-333333333333",
      name: "Card payment",
      category: "debt",
      joint: false,
      monthly: 100,
      addedBy: "you",
    },
    { line: null, name: "Rent", category: "housing", joint: true, monthly: 600, addedBy: "other" },
    {
      line: null,
      name: "Groceries",
      category: "expenses",
      joint: false,
      monthly: 390,
      addedBy: "other",
    },
    {
      line: null,
      name: "Regular saver",
      category: "savings",
      joint: false,
      monthly: 150,
      addedBy: "other",
    },
  ],
  categories: [
    { category: "housing", monthly: 1200 },
    { category: "expenses", monthly: 430 },
    { category: "savings", monthly: 150 },
    { category: "debt", monthly: 100 },
    { category: "bills", monthly: 90 },
  ],
  totalMonthly: 1970,
  countsJointLines: true,
  breathingRoom: {
    months: 5.4,
    moneyToDrawOn: 11_000,
    monthlyEssentials: 2050,
    countsJointItems: true,
    usesEstimatedMinimums: false,
  },
  breathingRoomMissing: null,
  yours: [],
};
