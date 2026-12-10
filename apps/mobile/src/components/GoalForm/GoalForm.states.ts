import type { GoalFormProps } from "./GoalForm";

const noop = () => {};

const accounts = [
  { id: "easy", name: "Easy access savings" },
  { id: "isa", name: "Cash ISA" },
];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const goalFormStates = {
  /** A new goal on the Savings screen with two accounts: it asks which one. */
  create: {
    mode: "create",
    initial: { accountId: "", label: null, targetAmount: null, targetDate: null },
    accounts,
    onSave: noop,
    onCancel: noop,
  },
  /** A new goal where the account is known (the account screen). */
  createOnAccount: {
    mode: "create",
    initial: { accountId: "easy", label: null, targetAmount: null, targetDate: null },
    onSave: noop,
    onCancel: noop,
  },
  /** Changing a saved goal, with Remove. */
  change: {
    mode: "change",
    initial: { accountId: "easy", label: "Holiday", targetAmount: 3000, targetDate: "2027-08-01" },
    onSave: noop,
    onCancel: noop,
    onRemove: noop,
  },
  /** A save running. */
  saving: {
    mode: "change",
    initial: { accountId: "easy", label: "Holiday", targetAmount: 3000, targetDate: null },
    saving: true,
    onSave: noop,
    onCancel: noop,
    onRemove: noop,
  },
  /** A save that failed. */
  failed: {
    mode: "change",
    initial: { accountId: "easy", label: "Holiday", targetAmount: 3000, targetDate: null },
    error: "We could not reach Flump. Check your connection and try again.",
    onSave: noop,
    onCancel: noop,
    onRemove: noop,
  },
  /** The connection dropped while open. */
  offline: {
    mode: "change",
    initial: { accountId: "easy", label: "Holiday", targetAmount: 3000, targetDate: null },
    offline: true,
    onSave: noop,
    onCancel: noop,
    onRemove: noop,
  },
} satisfies Record<string, GoalFormProps>;
