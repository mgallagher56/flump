import type { DebtListProps, DebtListRow } from "./DebtList";

const noop = () => {};

const row = (i: number): DebtListRow => ({
  id: `debt-${i}`,
  name: `Card ${i}`,
  detail: "Credit card",
  balance: 100 * i,
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const debtListStates = {
  /** The home owner's two debts (personas.ts HOMEOWNER). */
  owner: {
    debts: [
      { id: "car", name: "Car loan", detail: "Personal loan", balance: 8400 },
      { id: "card", name: "Credit card", detail: "Credit card", balance: 1200 },
    ],
    onEdit: noop,
  },
  rateMissing: {
    debts: [
      { id: "card", name: "Credit card", detail: "Credit card · Rate not added", balance: 1800 },
    ],
    onEdit: noop,
  },
  /** Ten debts: eight shown, two behind "Show all debts". */
  long: { debts: Array.from({ length: 10 }, (_, i) => row(i + 1)), onEdit: noop },
  /** A card and a current account below zero, read-only, opening its account. */
  overdrawn: {
    debts: [{ id: "card", name: "Credit card", detail: "Credit card", balance: 1200 }],
    overdrawn: [
      {
        id: "current",
        name: "Everyday",
        detail: "Current account below zero · Overdraft limit £500",
        balance: 240,
      },
    ],
    onEdit: noop,
    onOpenAccount: noop,
  },
  /** Offline: read-only rows. */
  offline: {
    debts: [{ id: "car", name: "Car loan", detail: "Personal loan", balance: 8400 }],
  },
} satisfies Record<string, DebtListProps>;
