import type { BudgetDatesFormProps } from "./BudgetDatesForm";

const noop = () => undefined;
const base = { entryName: "Nursery", today: "2026-12", onUse: noop, onCancel: noop };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const budgetDatesFormStates = {
  empty: { ...base, initial: { startMonth: null, endMonth: null, amountChanges: [] } },
  filled: {
    ...base,
    initial: {
      startMonth: "2026-09",
      endMonth: "2028-08",
      amountChanges: [{ month: "2027-09", amount: 700 }],
    },
  },
  linked: {
    ...base,
    entryName: "Rent",
    initial: { startMonth: "2026-09", endMonth: null, amountChanges: [] },
    allowChanges: false,
  },
} satisfies Record<string, BudgetDatesFormProps>;
