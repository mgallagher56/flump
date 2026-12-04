import type { SavingsListProps, SavingsListRow } from "./SavingsList";

const noop = () => {};

const row = (i: number): SavingsListRow => ({
  id: `saving-${i}`,
  name: `Saver ${i}`,
  kind: "Savings",
  balance: 1000 * i,
});

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const savingsListStates = {
  /** The home owner's two savings accounts (personas.ts HOMEOWNER): one kind, so no kind line. */
  owner: {
    accounts: [
      { id: "easy", name: "Easy access savings", kind: "Savings", balance: 7600 },
      { id: "isa", name: "Cash ISA", kind: "Savings", balance: 10_000 },
    ],
    onEdit: noop,
  },
  /** Savings and an investment: each row says its kind. */
  mixed: {
    accounts: [
      { id: "easy", name: "Easy access savings", kind: "Savings", balance: 8200 },
      { id: "sas", name: "Stocks and shares ISA", kind: "Investment", balance: 15_500 },
    ],
    onEdit: noop,
  },
  /** Ten accounts: eight shown, two behind "Show all". */
  long: { accounts: Array.from({ length: 10 }, (_, i) => row(i + 1)), onEdit: noop },
  /** Offline: read-only rows. */
  offline: {
    accounts: [{ id: "easy", name: "Easy access savings", kind: "Savings", balance: 7600 }],
  },
} satisfies Record<string, SavingsListProps>;
