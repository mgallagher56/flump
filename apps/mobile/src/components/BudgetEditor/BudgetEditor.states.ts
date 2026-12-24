import type { BudgetEditorProps } from "./BudgetEditor";

const noop = () => undefined;
const childCosts = {
  entries: [],
  onAdd: async () => "saved" as const,
  makeKey: () => "key",
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const budgetEditorStates = {
  renter: {
    sections: [
      {
        category: "income",
        rows: [
          {
            id: "salary",
            name: "Salary after tax",
            amount: 2085,
            frequency: "monthly",
          },
        ],
      },
      {
        category: "housing",
        rows: [{ id: "rent", name: "Rent", amount: 950, frequency: "monthly" }],
      },
      {
        category: "bills",
        rows: [
          {
            id: "shared",
            name: "Shared energy",
            amount: 1200,
            frequency: "annual",
            note: "Joint, 50%",
          },
        ],
      },
      {
        category: "savings",
        rows: [
          {
            id: "saving",
            name: "Monthly saving",
            amount: 150,
            frequency: "monthly",
            offer: {
              label: "Link to Easy access savings",
              name: "Link Monthly saving to Easy access savings",
              onUse: async () => undefined,
            },
          },
        ],
      },
      { category: "pets", rows: [], onRemove: async () => undefined },
    ],
    onEdit: noop,
    onAdd: noop,
    onAddCategory: noop,
    onFinish: noop,
    childCosts,
  },
  linkedNotSet: {
    sections: [
      {
        category: "income",
        rows: [
          {
            id: "take-home",
            name: "Take-home pay",
            amount: null,
            frequency: "monthly",
          },
        ],
      },
    ],
    onEdit: noop,
    onAdd: noop,
    onAddCategory: noop,
    onFinish: noop,
    childCosts,
  },
} satisfies Record<string, BudgetEditorProps>;
