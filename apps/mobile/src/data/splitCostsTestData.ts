import type {
  AddSplitCostRequest,
  SplitActivityDto,
  SplitCostDto,
  SplitGroupResponse,
  SplitGroupSummaryDto,
  SharedSplitGroupResponse,
} from "@flump/api-contract";
import { DEFAULT_CURRENCY } from "@flump/format";
import type { QueuedEdit } from "./outbox";
import { keptCostBody } from "./splitCostsKept";

/** Tests and the gallery only: a group with sums worked by hand, as web's fixtures. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const SAM = id(1);
export const PRIYA = id(2);
export const TOM = id(3);
export const FLAT = id(11);
export const DINNER = id(12);
export const TAXI = id(13);
export const GROUP = id(100);
export const VERSION = "2026-12-20T11:00:00.000Z";
export const TODAY = "2026-12-22";
const at = "2026-12-20T10:00:00.000Z";

const person = (personId: string, name: string, hasFlump = false) => ({
  id: personId,
  name,
  hasFlump,
  hasLeft: false,
  updatedAt: VERSION,
});

/** The dinner in euros, which Tom was not at, and the flat. */
export const LISBON_COSTS: [SplitCostDto, SplitCostDto] = [
  {
    id: DINNER,
    what: "Dinner",
    amount: 50,
    paidBy: PRIYA,
    date: "2026-12-19",
    method: "equal",
    parts: [SAM, PRIYA].map((personId) => ({ personId, amount: 25, shares: null })),
    original: { amount: 58, currency: "EUR", rate: 1.16 },
    addedBy: SAM,
    createdAt: at,
    updatedAt: VERSION,
  },
  {
    id: FLAT,
    what: "Flat",
    amount: 90,
    paidBy: SAM,
    date: "2026-12-18",
    method: "equal",
    parts: [SAM, PRIYA, TOM].map((personId) => ({ personId, amount: 30, shares: null })),
    original: null,
    addedBy: SAM,
    createdAt: at,
    updatedAt: VERSION,
  },
];

/**
 * Sam paid 90.00 for the flat, 30.00 each. Priya paid 58.00 euros at 1.16 (50.00) for dinner, for
 * her and Sam, 25.00 each. So Sam's cost is 55.00 and Sam is owed 35.00; Priya's cost is 55.00 and
 * she owes 5.00; Tom's cost is 30.00 and he owes 30.00.
 */
export const LISBON: SplitGroupResponse = {
  id: GROUP,
  name: "Lisbon",
  currency: DEFAULT_CURRENCY,
  you: SAM,
  people: [person(SAM, "Sam", true), person(PRIYA, "Priya"), person(TOM, "Tom")],
  costs: LISBON_COSTS,
  payments: [],
  createdAt: at,
  updatedAt: VERSION,
};

/** The same group as its share link shows it, with nothing of who has Flump or who added what. */
export const SHARED_LISBON: SharedSplitGroupResponse = {
  name: LISBON.name,
  currency: LISBON.currency,
  people: LISBON.people.map(({ id: personId, name, hasLeft }) => ({ id: personId, name, hasLeft })),
  costs: LISBON.costs.map(({ id: costId, what, amount, paidBy, date, original, parts }) => ({
    id: costId,
    what,
    amount,
    paidBy,
    date,
    original,
    parts: parts.map(({ personId, amount: part }) => ({ personId, amount: part })),
  })),
  payments: LISBON.payments,
};

const line = {
  by: SAM,
  personId: null,
  changed: [],
  canRestore: false,
  at,
} satisfies Partial<SplitActivityDto>;

export const LISBON_ACTIVITY: Array<SplitActivityDto> = [
  {
    ...line,
    id: id(21),
    kind: "costDeleted",
    costId: TAXI,
    what: "Taxi",
    amount: 12.5,
    canRestore: true,
  },
  { ...line, id: id(22), kind: "costAdded", costId: FLAT, what: "Flat", amount: 90 },
];

export const LISBON_SUMMARY: SplitGroupSummaryDto = {
  id: GROUP,
  name: "Lisbon",
  currency: DEFAULT_CURRENCY,
  peopleCount: 3,
  costCount: 2,
  yourCost: 55,
  yourBalance: 35,
  allSettled: false,
  lastUsedAt: at,
};

export const TRAM = id(14);
/** Sam pays 12.00 for the tram for all three, 4.00 each: Sam's cost is 59.00, and Sam is owed 43.00. */
export const TRAM_COST: AddSplitCostRequest = {
  id: TRAM,
  what: "Tram",
  amount: 12,
  paidBy: SAM,
  date: TODAY,
  method: "equal",
  people: [SAM, PRIYA, TOM].map((personId) => ({ personId })),
  original: null,
};

/** A cost added with no signal, as the phone keeps it. */
export const keptCostEdit = (
  over: Partial<QueuedEdit> = {},
  cost: AddSplitCostRequest = TRAM_COST,
): QueuedEdit => ({
  id: cost.id,
  kind: "splitCost.add",
  queuedAt: Date.parse(at),
  target: cost.id,
  body: keptCostBody(LISBON, cost),
  ...over,
});
