import type { BudgetEntryItem, YearPlanFacts } from "@flump/finance-engine";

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

/** The example household of the approved design: £200 left over in a usual month. */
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
