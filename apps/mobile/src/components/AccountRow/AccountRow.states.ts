import type { AccountRowProps } from "./AccountRow";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const accountRowStates = {
  asset: { name: "Easy access savings", typeLine: "Savings", balance: 7600, onPress: noop },
  nameSaysType: { name: "Current account", typeLine: null, balance: 3400, onPress: noop },
  jointDebt: {
    name: "Residential mortgage",
    typeLine: "Mortgage · Joint, 50%",
    balance: 93_000,
    onPress: noop,
  },
  overdrawn: { name: "Current account", typeLine: null, balance: 350, onPress: noop },
  /**
   * Web's note on a savings account below zero. The Accounts list leaves the note out while
   * amounts are hidden (E12 S18, owner decision 9 Dec 2026), as it would give the sign away.
   */
  belowZeroToCheck: {
    name: "Rainy day",
    typeLine: "Savings",
    balance: 150,
    note: "This balance is below zero. Check the amount or the account type.",
    onPress: noop,
  },
  debtWithTile: {
    name: "Credit card",
    typeLine: "Credit card · Rate not added",
    balance: 1200,
    tile: { name: "trending-down", tone: "apricot" },
    onPress: noop,
  },
  readOnly: { name: "Car loan", typeLine: "Personal loan", balance: 8400 },
  noBalance: { name: "Pension", typeLine: null, balance: undefined, onPress: noop },
  /** The Pension list with one pot: its balance is the hero, so the row leaves it out (S12). */
  balanceHidden: {
    name: "Workplace pension",
    typeLine: "Current pot",
    balance: 96_000,
    showBalance: false,
    tile: { name: "coins", tone: "sky" },
    onPress: noop,
  },
  longName: {
    name: "Stocks and shares ISA with a much longer name than most",
    typeLine: "Stocks and shares ISA",
    balance: 15_500,
    onPress: noop,
  },
} satisfies Record<string, AccountRowProps>;
