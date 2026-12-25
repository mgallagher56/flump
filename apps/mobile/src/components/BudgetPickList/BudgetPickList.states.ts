import { NO_BUDGET_PICKS } from "@flump/finance-engine/budget";
import type { BudgetPickListProps } from "./BudgetPickList";

const base = {
  entries: [],
  picks: NO_BUDGET_PICKS,
  onPicksChange: () => undefined,
  ukRules: true,
};

export const budgetPickListStates = {
  nothingTicked: base,
  someTicked: {
    ...base,
    entries: [{ name: "Rent", category: "housing" }],
    picks: { ticked: new Set(["Home insurance", "Fuel", "Allotment"]), own: ["Allotment"] },
  },
  outsideUk: { ...base, ukRules: false },
  saving: { ...base, disabled: true },
} satisfies Record<string, BudgetPickListProps>;
