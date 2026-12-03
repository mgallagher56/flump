import { compareAvalancheAndSnowball } from "@flump/finance-engine/debt";
import type { DebtItem } from "@flump/finance-engine/debt";
import type { PayExtraToolProps } from "./PayExtraTool";

const noop = () => {};

/** The home owner's two debts (personas.ts HOMEOWNER): 8,400 at 7.9% and 1,200 at 22.9%. */
export const OWNER_DEBTS: Array<DebtItem> = [
  {
    id: "car",
    name: "Car loan",
    balance: 8400,
    apr: 7.9,
    aprKnown: true,
    minimumPayment: 265,
    type: "loan",
  },
  {
    id: "card",
    name: "Credit card",
    balance: 1200,
    apr: 22.9,
    aprKnown: true,
    minimumPayment: 40,
    type: "credit_card",
  },
];

/** A fixed month, so the table's labels do not move with the clock. */
const TODAY = new Date(2026, 10, 20);

const base = {
  startBalance: 9600,
  onExtraChange: noop,
  order: "avalanche",
  onOrderChange: noop,
  monthlySurplus: 312,
  interestKnown: true,
  today: TODAY,
} as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payExtraToolStates = {
  /** £0 extra: the prompt, and the interest at minimum payments. */
  atMinimum: { ...base, comparison: compareAvalancheAndSnowball(OWNER_DEBTS, 0), extra: null },
  /** £100 extra a month: ten months sooner. */
  withExtra: { ...base, comparison: compareAvalancheAndSnowball(OWNER_DEBTS, 100), extra: 100 },
  /** No budget: the link to set one up. */
  noBudget: {
    ...base,
    comparison: compareAvalancheAndSnowball(OWNER_DEBTS, 0),
    extra: null,
    monthlySurplus: null,
    onSetUpBudget: noop,
  },
  /** A rate missing: "Interest this year" is left out. */
  interestUnknown: {
    ...base,
    comparison: compareAvalancheAndSnowball(OWNER_DEBTS, 50),
    extra: 50,
    interestKnown: false,
  },
} satisfies Record<string, PayExtraToolProps>;
