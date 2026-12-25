import type { BudgetEntryItem, GoalOrderFacts, YearPlanFacts } from "@flump/finance-engine";

const line = (over: Partial<BudgetEntryItem> & { id: string }): BudgetEntryItem => ({
  category: "expenses",
  name: over.id,
  amount: 0,
  frequency: "monthly",
  isIncome: false,
  isEssential: true,
  ...over,
});

const yearly = { category: "bills", frequency: "annual" } as const;

export const HOUSEHOLD_LINES: Array<BudgetEntryItem> = [
  line({ id: "pay", name: "Salary", category: "income", amount: 2400, isIncome: true }),
  line({ id: "rent", name: "Rent", category: "housing", amount: 950 }),
  line({ id: "bills", name: "Bills", category: "bills", amount: 790 }),
  line({ id: "food", name: "Food", amount: 310 }),
  line({ id: "isa", name: "Cash ISA", category: "savings", amount: 150 }),
  line({ id: "car", name: "Car insurance", amount: 600, dueMonths: [3], ...yearly }),
  line({ id: "mot", name: "MOT and service", amount: 180, dueMonths: [9], ...yearly }),
  line({ id: "xmas", name: "Christmas", amount: 480, dueMonths: [12], ...yearly }),
];

export const HOUSEHOLD_FACTS: YearPlanFacts = {
  lines: HOUSEHOLD_LINES,
  savings: 5000,
  thisMonth: "2027-01",
};

export const GOAL_FACTS: GoalOrderFacts = {
  items: [
    {
      kind: "debt",
      id: "card",
      name: "Card",
      accountId: "card",
      paidNow: 50,
      ownDate: null,
      inBudget: true,
      owed: 1200,
      apr: 0,
      dealEnds: null,
    },
    {
      kind: "goal",
      id: "holiday",
      name: "Holiday",
      accountId: "isa",
      paidNow: 25,
      ownDate: "2028-06-01",
      inBudget: true,
      target: 1500,
      balance: 600,
      rate: 0,
    },
    {
      kind: "goal",
      id: "fund",
      name: "Emergency fund",
      accountId: "saver",
      paidNow: 0,
      ownDate: null,
      inBudget: true,
      target: 3000,
      balance: 1000,
      rate: 0,
    },
  ],
  leftOver: 95,
  hasIncome: true,
  notSet: [],
  withoutAmount: [],
  today: new Date("2026-12-24T12:00:00Z"),
};

export const SAVED_ORDER = [
  { kind: "debt", id: "card" },
  { kind: "goal", id: "holiday" },
];
