import type { SetupChecklistProps } from "./SetupChecklist";

const noop = () => {};
const handlers = { onOpenStep: noop, onSkipStep: noop, onDismiss: noop };

const fresh = {
  hasAccounts: false,
  hasBudget: false,
  hasSavings: false,
  hasPension: false,
  hasMortgageAccount: false,
  hasTax: false,
  completedSteps: [],
  enabledPages: ["accounts", "budget", "savings", "pension"],
  dismissed: false,
  ...handlers,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const setupChecklistStates = {
  fresh,
  partDone: { ...fresh, hasAccounts: true, hasBudget: true },
  skipError: { ...fresh, skipError: "We could not save that step change. Try again." },
  offline: { ...fresh, offline: true },
} satisfies Record<string, SetupChecklistProps>;
