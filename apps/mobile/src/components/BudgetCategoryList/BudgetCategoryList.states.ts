import type { BudgetCategoryListProps } from "./BudgetCategoryList";

/** The renter persona's spending (apps/e2e/support/personas.ts), in the engine's order. */
const RENTER: BudgetCategoryListProps["rows"] = [
  {
    category: "housing",
    total: 950,
    count: 1,
    notSet: false,
    entries: [{ id: "rent", name: "Rent", figure: { kind: "nameOnly" } }],
  },
  {
    category: "bills",
    total: 295,
    count: 4,
    notSet: false,
    entries: [{ id: "council", name: "Council tax", figure: { kind: "amount", monthly: 115 } }],
  },
  {
    category: "expenses",
    total: 565,
    count: 5,
    notSet: false,
    entries: [
      { id: "groceries", name: "Groceries", figure: { kind: "amount", monthly: 250 } },
      { id: "travel", name: "Travel", figure: { kind: "amount", monthly: 120 } },
    ],
  },
];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const budgetCategoryListStates = {
  renter: {
    rows: RENTER,
    goingOut: 1810,
    metaFor: (c) => (c === "housing" ? "Renting" : undefined),
  },
  withEdit: { rows: RENTER, goingOut: 1810, onEditBudget: () => undefined },
  notSet: {
    goingOut: null,
    rows: [
      {
        category: "savings",
        total: 0,
        count: 1,
        notSet: true,
        entries: [
          {
            id: "isa",
            name: "ISA saving",
            figure: { kind: "notSet" },
            source: "Linked to Stocks ISA, which has no monthly saving saved",
          },
        ],
      },
    ],
  },
  ownCategories: {
    rows: [
      ...RENTER,
      { category: "car", total: 120, count: 1, notSet: false, entries: [] },
      { category: "pets", total: 70, count: 1, notSet: false, entries: [] },
      { category: "savings", total: 150, count: 1, notSet: false, entries: [] },
    ],
    goingOut: 2000,
  },
  mortgageLink: {
    goingOut: 1250,
    rows: [{ ...(RENTER[0] as BudgetCategoryListProps["rows"][number]), total: 1250 }],
    metaFor: () => "Mortgage",
    linkFor: () => () => undefined,
  },
} satisfies Record<string, BudgetCategoryListProps>;
