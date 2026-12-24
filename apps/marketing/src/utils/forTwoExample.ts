import type { SplitPart } from "../components/SplitBar/SplitBar";
import { formatGbp } from "./pounds";

/**
 * The example figures of the "A budget for two" page and its home tile: two invented people who
 * share a rent, an energy bill, broadband and groceries. Written out here so no page carries the
 * finance engine for a fixed example; `forTwoExample.test.ts` holds every figure to the app's own
 * shared budget (`combineHouseholdBudget`).
 */
export interface SharedCost {
  id: string;
  name: string;
  category: "Housing" | "Bills" | "Food";
  /** A joint cost: `monthly` is the share of the person who added it. */
  joint: boolean;
  addedBy: "Alex" | "Sam";
  /** Pounds a month. */
  monthly: number;
}

const COSTS: ReadonlyArray<SharedCost> = [
  { id: "rent-a", name: "Rent", category: "Housing", joint: true, addedBy: "Alex", monthly: 475 },
  { id: "rent-s", name: "Rent", category: "Housing", joint: true, addedBy: "Sam", monthly: 475 },
  { id: "energy-a", name: "Energy", category: "Bills", joint: true, addedBy: "Alex", monthly: 60 },
  { id: "energy-s", name: "Energy", category: "Bills", joint: true, addedBy: "Sam", monthly: 60 },
  {
    id: "broadband",
    name: "Broadband",
    category: "Bills",
    joint: false,
    addedBy: "Alex",
    monthly: 30,
  },
  {
    id: "groceries",
    name: "Groceries",
    category: "Food",
    joint: false,
    addedBy: "Sam",
    monthly: 300,
  },
];

/** What the two share: one total and no figure for either person, as in the app. */
export const EXAMPLE_TWO = {
  costs: COSTS,
  total: 1400,
  breathingRoom: { months: 3, moneyToDrawOn: 4200, essentials: 1400 },
} as const;

const HOUSING = { id: "housing", name: "Housing", amount: 950, tone: "teal" } as const;
const BILLS = { id: "bills", name: "Bills", amount: 150, tone: "sky" } as const;
const FOOD = { id: "food", name: "Food", amount: 300, tone: "sage" } as const;

/** What each category comes to, for the page: every one in the key, the narrow one's amount too. */
export const EXAMPLE_TWO_PARTS: ReadonlyArray<SplitPart> = [
  { ...HOUSING, mark: `Housing ${formatGbp(HOUSING.amount)}`, keyLabel: "Housing" },
  { ...BILLS, keyLabel: `Bills: ${formatGbp(BILLS.amount)}` },
  { ...FOOD, mark: formatGbp(FOOD.amount), keyLabel: "Food" },
];

/** The same bar on the home tile, names only: the key holds the one that does not fit. */
export const EXAMPLE_TILE_PARTS: ReadonlyArray<SplitPart> = [
  { ...HOUSING, mark: "Housing" },
  { ...BILLS, keyLabel: "Bills" },
  { ...FOOD, mark: "Food" },
];
