import type { TaxRecordFormProps } from "./TaxRecordForm";

const noop = () => undefined;

const blank = {
  name: "",
  source: "self-employed",
  type: "income",
  category: "self_employed_income",
  amount: null,
  date: "2026-04-06",
  frequency: "monthly",
  endDate: "",
  notes: "",
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const taxRecordFormStates = {
  /** Adding self-employed income: web's blank record on the tax year's first day. */
  add: { mode: "add", initial: blank, onSave: noop, onCancel: noop },
  /** Editing rent linked to a property: the link shown, never changed, and the website link. */
  editLinked: {
    mode: "edit",
    initial: {
      ...blank,
      name: "Flat rent",
      source: "rental",
      category: "rental_income",
      amount: 1500,
      notes: "Agent pays on the 6th",
    },
    linkedAccount: "Flat A",
    elsewhere: [{ label: "Link this record to an account on the website", onPress: noop }],
    onSave: noop,
    onCancel: noop,
    onDelete: noop,
  },
  /** A save that failed: what was typed stays, with web's words above it. */
  failed: {
    mode: "edit",
    initial: { ...blank, name: "Design work", amount: 2000 },
    error: "We could not save your changes. Nothing has changed. Try again.",
    onSave: noop,
    onCancel: noop,
    onDelete: noop,
  },
  /** The connection dropped while open: nothing can be sent. */
  offline: {
    mode: "add",
    initial: blank,
    offline: true,
    onSave: noop,
    onCancel: noop,
  },
} satisfies Record<string, TaxRecordFormProps>;
