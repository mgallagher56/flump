import type { PensionPaymentFormProps } from "./PensionPaymentForm";

const noop = () => undefined;

const blank = {
  name: "Pension payment",
  source: "savings",
  type: "expense",
  category: "personal_pension",
  amount: null,
  date: "2026-04-06",
  frequency: "monthly",
  endDate: "",
  notes: "",
  accountId: null,
} as const;

const accounts = [
  { id: "sipp", name: "My SIPP", type: "Pension" },
  { id: "easy-access", name: "Easy access", type: "Saving" },
] as const;

export const pensionPaymentFormStates = {
  add: { mode: "add", initial: blank, accounts, onSave: noop, onCancel: noop },
  edit: {
    mode: "edit",
    initial: { ...blank, name: "SIPP", amount: 80, notes: "Paid on the 1st", accountId: "sipp" },
    accounts,
    onSave: noop,
    onCancel: noop,
    onDelete: noop,
  },
  /** A save that failed: what was typed stays. */
  failed: {
    mode: "edit",
    initial: { ...blank, amount: 80 },
    error: "We could not save your changes. Nothing has changed. Try again.",
    onSave: noop,
    onCancel: noop,
    onDelete: noop,
  },
} as const satisfies Record<string, PensionPaymentFormProps>;
