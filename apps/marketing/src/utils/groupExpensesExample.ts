import type { PersonBalance } from "../components/BalanceBars/BalanceBars";
import type { SettlePayment } from "../components/SettleRibbons/ribbonLayout";
import type { SplitPart } from "../components/SplitBar/SplitBar";
import type { ChartTone } from "./chartTone";

/**
 * The example figures of the Group expenses page and its home tile: three invented people on one
 * trip. Written out here so no page carries the finance engine for a fixed example;
 * `groupExpensesExample.test.ts` holds every one to what the app itself works out from the costs
 * (`@flump/finance-engine/split-costs` and `splitBillTool`).
 */
interface ExamplePerson {
  id: string;
  name: string;
  tone: ChartTone;
}

const ASHA: ExamplePerson = { id: "asha", name: "Asha", tone: "teal" };
const BEN: ExamplePerson = { id: "ben", name: "Ben", tone: "sky" };
const CHLOE: ExamplePerson = { id: "chloe", name: "Chloe", tone: "sage" };

const APARTMENT = { what: "Apartment", amount: 360, paidBy: ASHA.id } as const;
const DINNER = { what: "Dinner", amount: 90, paidBy: BEN.id } as const;
const TAXI = { what: "Taxi", amount: 30, paidBy: CHLOE.id } as const;

const BALANCES: ReadonlyArray<PersonBalance> = [
  { ...ASHA, balance: 200 },
  { ...BEN, balance: -70 },
  { ...CHLOE, balance: -130 },
];

const PAYMENTS: ReadonlyArray<SettlePayment> = [
  { from: CHLOE, to: ASHA, amount: 130 },
  { from: BEN, to: ASHA, amount: 70 },
];

/** The trip: what it cost, where everyone stands with every cost split equally, and one way to settle. */
export const EXAMPLE_TRIP = {
  name: "Lisbon",
  costs: [APARTMENT, DINNER, TAXI],
  total: 480,
  each: 160,
  balances: BALANCES,
  payments: PAYMENTS,
} as const;

export interface ExampleSplit {
  id: "equal" | "percentages" | "exact";
  title: string;
  what: string;
  amount: number;
  /** Added to the line under the title, for a split that needs it. */
  how?: string;
  parts: ReadonlyArray<SplitPart>;
}

const part = (person: ExamplePerson, amount: number): SplitPart => ({
  ...person,
  amount,
  mark: person.name.charAt(0),
});

/** One cost under each way the app can split it. Each stands alone: none is the trip's own split. */
export const EXAMPLE_SPLITS: ReadonlyArray<ExampleSplit> = [
  {
    id: "equal",
    title: "Equally",
    what: DINNER.what,
    amount: DINNER.amount,
    parts: [part(ASHA, 30), part(BEN, 30), part(CHLOE, 30)],
  },
  {
    id: "percentages",
    title: "By percentage",
    what: APARTMENT.what,
    amount: APARTMENT.amount,
    how: "split 50%, 25% and 25%",
    parts: [part(ASHA, 180), part(BEN, 90), part(CHLOE, 90)],
  },
  {
    id: "exact",
    title: "By exact amounts",
    what: "Groceries",
    amount: 48,
    parts: [part(ASHA, 20), part(BEN, 16.5), part(CHLOE, 11.5)],
  },
];

/** A cost in euros. `rate` is pounds for one euro. */
export const EXAMPLE_FOREIGN_COST = {
  what: "Museum",
  euros: 50,
  rate: 0.87,
  pounds: 43.5,
} as const;

/** Two costs added on a phone: one still waiting for a signal. */
export const EXAMPLE_OFFLINE = { waiting: TAXI, sent: DINNER } as const;

/** One bill split with no account. */
export const EXAMPLE_BILL = { bill: 96, tipPercent: 10, people: 4, each: 26.4 } as const;
