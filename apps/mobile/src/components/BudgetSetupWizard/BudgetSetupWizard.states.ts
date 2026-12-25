import type { BudgetSetupWizardProps } from "./BudgetSetupWizard";

const saved = async () => "saved" as const;
const noop = () => undefined;
const base = {
  housingPayment: null,
  onAddEntry: saved,
  onComplete: noop,
  onCancel: noop,
  makeKey: () => "key",
} as const;

/** The wizard's states for the gallery and the 200% text checks. */
export const budgetSetupWizardStates = {
  setup: { ...base, mode: "setup", entries: [] },
  addSome: {
    ...base,
    mode: "add",
    entries: [
      { name: "Groceries", category: "expenses" },
      { name: "Council Tax", category: "bills" },
    ],
  },
} satisfies Record<string, BudgetSetupWizardProps>;
