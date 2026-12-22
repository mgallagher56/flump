import type { QuickActionKey } from "@flump/api-contract";

/**
 * The phone's home screen widgets (F4): their names in the phone's widget picker, and their words.
 * The product's name is typed out, not read from `@flump/copy/brand`: src/widgets/quickAddResting.ts
 * reads this file where no package can be loaded. quickAdd.test.ts holds it to the brand's.
 */
export const QUICK_ADD_WIDGET_COPY = {
  /** The widget's name in the picker. */
  title: "Quick add",
  /** What the picker says about it. */
  description: "Your quick actions, one tap from your home screen.",
  /** Signed out, or with no quick actions picked. */
  open: "Open Flump",
  openHint: "Your quick actions show here when you are signed in.",
} as const;

/** A quick action's words on a widget button, which holds two short lines. */
export const QUICK_ACTION_SHORT_LABELS: Readonly<Record<QuickActionKey, string>> = {
  addAccount: "Add account",
  addExpense: "Add expense",
  logWork: "Log work",
  checkIn: "Check-in",
  addDebt: "Add debt",
  addPensionPot: "Add pension",
  addSavingsAccount: "Add savings",
};
