import type { HouseholdBudgetResponse } from "@flump/api-contract";
import { DEFAULT_CURRENCY } from "@flump/format";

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
      original: null,
      addedBy: "you",
    },
    {
      line: "11111111-1111-4111-8111-111111111111",
      name: "Council tax",
      category: "bills",
      joint: true,
      monthly: 90,
      original: null,
      addedBy: "you",
    },
    {
      line: "22222222-2222-4222-8222-222222222222",
      name: "Gym",
      category: "expenses",
      joint: false,
      monthly: 40,
      original: null,
      addedBy: "you",
    },
    {
      line: "33333333-3333-4333-8333-333333333333",
      name: "Card payment",
      category: "debt",
      joint: false,
      monthly: 100,
      original: null,
      addedBy: "you",
    },
    {
      line: null,
      name: "Rent",
      category: "housing",
      joint: true,
      monthly: 600,
      original: null,
      addedBy: "other",
    },
    {
      line: null,
      name: "Groceries",
      category: "expenses",
      joint: false,
      monthly: 390,
      original: null,
      addedBy: "other",
    },
    {
      line: null,
      name: "Regular saver",
      category: "savings",
      joint: false,
      monthly: 150,
      original: null,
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
  conversion: null,
  yours: [],
};

/**
 * One person in pounds, the other in euros at 80p, as the person in pounds sees it. By hand: €900 is
 * £720; 720 + 40 = 760; savings of €2,850 are £2,280, and 2,280 / 760 = 3 months.
 */
export const CONVERTED_EXAMPLE: HouseholdBudgetResponse = {
  ...SIGNED_EXAMPLE,
  lines: [
    {
      line: "22222222-2222-4222-8222-222222222222",
      name: "Water",
      category: "bills",
      joint: false,
      monthly: 40,
      original: null,
      addedBy: "you",
    },
    {
      line: null,
      name: "Rent",
      category: "housing",
      joint: false,
      monthly: 720,
      original: { amount: 900, currency: "EUR" },
      addedBy: "other",
    },
  ],
  categories: [
    { category: "housing", monthly: 720 },
    { category: "bills", monthly: 40 },
  ],
  totalMonthly: 760,
  countsJointLines: false,
  breathingRoom: {
    months: 3,
    moneyToDrawOn: 2280,
    monthlyEssentials: 760,
    countsJointItems: false,
    usesEstimatedMinimums: false,
  },
  conversion: {
    currency: DEFAULT_CURRENCY,
    rateDate: "2026-12-23",
    rates: [{ currency: "EUR", rate: 0.8 }],
  },
};

/** An amount is in another currency and there is no recent rate: no figure at all. */
export const NO_RATES_EXAMPLE: HouseholdBudgetResponse = {
  ...SIGNED_EXAMPLE,
  lines: [],
  categories: [],
  totalMonthly: null,
  countsJointLines: false,
  breathingRoom: null,
};
