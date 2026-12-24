import { NO_BUDGET_DATES } from "@flump/finance-engine/budget";
import type { LinkedEntryFormProps } from "./LinkedEntryForm";

const noop = () => undefined;
const base = { month: "2026-12", onSave: noop, onCancel: noop, checkAmount: () => null };
const rent = {
  title: "Rent",
  source:
    "The whole rent comes from your housing details. A change here updates them across Flump.",
  field: { label: "Rent each month", initial: 950 },
  ownership: { ownership: "joint" as const, sharePercent: 50 },
  dates: NO_BUDGET_DATES,
};
const saving = {
  title: "Monthly saving",
  source:
    "The monthly saving on Stocks ISA comes from the Stocks ISA page and is your share if the account is joint. Change it there.",
  figure: 150,
  link: { label: "Open Stocks ISA", onPress: noop },
  dates: NO_BUDGET_DATES,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const linkedEntryFormStates = {
  rent: { ...base, view: rent, canSetDates: true, onTypeOwn: noop },
  account: { ...base, view: saving, onTypeOwn: noop, onDelete: noop },
  notSet: {
    ...base,
    view: {
      title: "Take-home pay",
      source: "Linked to your take-home pay, which needs your salary in Income.",
      figure: null,
      link: { label: "Add your salary", onPress: noop },
    },
  },
  offline: { ...base, view: rent, offline: true },
  failed: {
    ...base,
    view: rent,
    error: "We could not save your changes. Nothing has changed. Try again.",
  },
} satisfies Record<string, LinkedEntryFormProps>;
