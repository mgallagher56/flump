import { payoffMonthLink } from "@flump/copy/debt";
import type { DebtListProps, DebtListRow } from "./DebtList";

const noop = () => {};

const row = (i: number): DebtListRow => ({
  id: `debt-${i}`,
  name: `Card ${i}`,
  type: "Credit Card",
  detail: "Credit card",
  balance: 100 * i,
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const debtListStates = {
  /** The home owner's two debts (personas.ts HOMEOWNER). */
  owner: {
    debts: [
      { id: "car", name: "Car loan", type: "Loan", detail: "Loan", balance: 8400 },
      {
        id: "card",
        name: "Credit card",
        type: "Credit Card",
        detail: "Credit card",
        balance: 1200,
      },
    ],
    onEdit: noop,
  },
  payoffMonths: {
    debts: [
      {
        id: "car",
        name: "Car loan",
        type: "Loan",
        detail: "Loan",
        balance: 8400,
        payoffLink: payoffMonthLink("Car loan", "2027-06-01"),
      },
      {
        id: "card",
        name: "Credit card",
        type: "Credit Card",
        detail: "Credit card",
        balance: 1200,
        payoffLink: payoffMonthLink("Credit card"),
      },
    ],
    onEdit: noop,
    onOpenPayoffMonth: noop,
  },
  rateMissing: {
    debts: [
      {
        id: "card",
        name: "Credit card",
        type: "Credit Card",
        detail: "Credit card · Rate not added",
        balance: 1800,
      },
    ],
    onEdit: noop,
  },
  /** Ten debts: eight shown, two behind "Show all 10 debts". */
  long: { debts: Array.from({ length: 10 }, (_, i) => row(i + 1)), onEdit: noop },
  /** A card and a current account below zero, read-only, opening its account. */
  overdrawn: {
    debts: [
      {
        id: "card",
        name: "Credit card",
        type: "Credit Card",
        detail: "Credit card",
        balance: 1200,
      },
    ],
    overdrawn: [
      {
        id: "current",
        name: "Everyday",
        type: "Current",
        detail: "Current account below zero · Overdraft limit £500",
        balance: 240,
      },
    ],
    onEdit: noop,
    onOpenAccount: noop,
  },
  /** Offline: read-only rows. */
  offline: {
    debts: [{ id: "car", name: "Car loan", type: "Loan", detail: "Loan", balance: 8400 }],
  },
} satisfies Record<string, DebtListProps>;
