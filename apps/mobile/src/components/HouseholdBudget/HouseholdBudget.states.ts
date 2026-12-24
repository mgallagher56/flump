import type { HouseholdBudgetResponse } from "@flump/api-contract";
import type { HouseholdBudgetProps } from "./HouseholdBudget";

const noop = () => undefined;
const COUNCIL_TAX = "11111111-1111-4111-8111-111111111111";
export const GYM = "22222222-2222-4222-8222-222222222222";
const CARD = "33333333-3333-4333-8333-333333333333";
const COURSE = "44444444-4444-4444-8444-444444444444";

/**
 * The worked example signed 22 December 2026 (docs/audit/plans/E34-C5-plan.md section 6), as person
 * A reads it. By hand: housing 600 + 600 = 1,200; expenses 40 + 390 = 430; all lines 600 + 90 + 40 +
 * 100 + 600 + 390 + 150 = 1,970; breathing room 11,000 / 2,050 = 5.37, stored as 5.4.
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
      line: COUNCIL_TAX,
      name: "Council tax",
      category: "bills",
      joint: true,
      monthly: 90,
      original: null,
      addedBy: "you",
    },
    {
      line: GYM,
      name: "Gym",
      category: "expenses",
      joint: false,
      monthly: 40,
      original: null,
      addedBy: "you",
    },
    {
      line: CARD,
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
  yours: [
    {
      line: "housing",
      name: "Rent",
      category: "housing",
      joint: true,
      monthly: 600,
      currency: "GBP",
      severalCurrencies: false,
      shared: true,
    },
    {
      line: COUNCIL_TAX,
      name: "Council tax",
      category: "bills",
      joint: true,
      monthly: 90,
      currency: "GBP",
      severalCurrencies: false,
      shared: true,
    },
    {
      line: GYM,
      name: "Gym",
      category: "expenses",
      joint: false,
      monthly: 40,
      currency: "GBP",
      severalCurrencies: false,
      shared: true,
    },
    {
      line: CARD,
      name: "Card payment",
      category: "debt",
      joint: false,
      monthly: 100,
      currency: "GBP",
      severalCurrencies: false,
      shared: true,
    },
    {
      line: COURSE,
      name: "Evening course",
      category: "bills",
      joint: false,
      monthly: null,
      currency: "GBP",
      severalCurrencies: false,
      shared: false,
    },
  ],
};

export const NOTHING_SHARED: HouseholdBudgetResponse = {
  lines: [],
  categories: [],
  totalMonthly: 0,
  countsJointLines: false,
  breathingRoom: null,
  breathingRoomMissing: "both",
  conversion: null,
  yours: SIGNED_EXAMPLE.yours.map((own) => ({ ...own, shared: false })),
};

/** The other person's €900 rent at 80p, as the person in pounds sees it: 720 + 40 = 760. */
export const CONVERTED_EXAMPLE: HouseholdBudgetResponse = {
  ...SIGNED_EXAMPLE,
  lines: [
    {
      line: GYM,
      name: "Gym",
      category: "expenses",
      joint: false,
      monthly: 40,
      original: null,
      addedBy: "you",
    },
    {
      line: null,
      name: "Rent",
      category: "housing",
      joint: true,
      monthly: 720,
      original: { amount: 900, currency: "EUR" },
      addedBy: "other",
    },
  ],
  categories: [
    { category: "housing", monthly: 720 },
    { category: "expenses", monthly: 40 },
  ],
  totalMonthly: 760,
  breathingRoom: null,
  breathingRoomMissing: "savings",
  conversion: {
    currency: "GBP",
    rateDate: "2026-12-23",
    rates: [{ currency: "EUR", rate: 0.8 }],
  },
};

/** No recent rate for an amount: no figure, and the person's own lines as they keep them. */
export const NO_RATES_EXAMPLE: HouseholdBudgetResponse = {
  ...NOTHING_SHARED,
  totalMonthly: null,
  breathingRoomMissing: null,
  yours: SIGNED_EXAMPLE.yours.map((own) => (own.line === GYM ? { ...own, currency: "EUR" } : own)),
};

const base = { withName: "Sam", onRetry: noop, onLineShareChange: noop };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const householdBudgetStates = {
  bothSharing: { ...base, budget: SIGNED_EXAMPLE },
  noSharedSavings: {
    ...base,
    budget: { ...SIGNED_EXAMPLE, breathingRoom: null, breathingRoomMissing: "savings" },
  },
  nothingShared: { ...base, budget: NOTHING_SHARED },
  twoCurrencies: { ...base, budget: CONVERTED_EXAMPLE },
  noRates: { ...base, budget: NO_RATES_EXAMPLE },
  loading: { ...base, budget: null },
  failed: { ...base, budget: null, failed: true },
  saving: { ...base, budget: SIGNED_EXAMPLE, sharePending: true },
} satisfies Record<string, HouseholdBudgetProps>;
