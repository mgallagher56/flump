import { budgetRingSlices } from "@flump/finance-engine/budget";
import type { BudgetRingProps } from "./BudgetRing";

const SLICES =
  budgetRingSlices(
    [
      { key: "housing", total: 500, notSet: false },
      { key: "bills", total: 300, notSet: false },
      { key: "other", total: 200, notSet: false },
    ],
    1000,
  ) ?? [];

const NAMES = { housing: "Housing", debt: "Debt", bills: "Bills", expenses: "Expenses" } as const;

const base = {
  slices: SLICES,
  goingOut: 1000,
  chosen: null,
  nameFor: (key) => (key === "other" ? "Other" : NAMES[key]),
  onChoose: () => undefined,
} satisfies BudgetRingProps;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const budgetRingStates = {
  total: base,
  chosen: { ...base, chosen: "bills" },
} satisfies Record<string, BudgetRingProps>;
