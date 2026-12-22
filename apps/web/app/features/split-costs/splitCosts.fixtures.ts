import type {
  SharedSplitGroupResponse,
  SplitActivityDto,
  SplitGroupResponse,
} from "@flump/api-contract";
import { DEFAULT_CURRENCY } from "@flump/format";
import type { SaveState } from "~/hooks/useIntentSave";

/** A group for the tests and stories, with sums worked by hand. */
const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
export const SAM = id(1);
export const PRIYA = id(2);
export const TOM = id(3);
export const FLAT = id(11);
export const DINNER = id(12);
const at = "2026-12-20T10:00:00.000Z";
export const VERSION = "2026-12-20T11:00:00.000Z";

const person = (personId: string, name: string, hasFlump = false) => ({
  id: personId,
  name,
  hasFlump,
  hasLeft: false,
  updatedAt: VERSION,
});

/**
 * Sam paid 90.00 for the flat, 30.00 each. Priya paid 58.00 euros at 1.16 (50.00) for dinner, for
 * her and Sam, 25.00 each. So Sam's cost is 55.00 and Sam is owed 35.00; Priya's cost is 55.00 and
 * she owes 5.00; Tom's cost is 30.00 and he owes 30.00.
 */
export const LISBON: SplitGroupResponse = {
  id: id(100),
  name: "Lisbon",
  currency: DEFAULT_CURRENCY,
  you: SAM,
  people: [person(SAM, "Sam", true), person(PRIYA, "Priya"), person(TOM, "Tom")],
  costs: [
    {
      id: DINNER,
      what: "Dinner",
      amount: 50,
      paidBy: PRIYA,
      date: "2026-12-19",
      method: "equal",
      parts: [
        { personId: SAM, amount: 25, shares: null },
        { personId: PRIYA, amount: 25, shares: null },
      ],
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
  ],
  payments: [],
  createdAt: at,
  updatedAt: VERSION,
};

const TAXI = id(13);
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

export const IDLE: SaveState = {
  saving: false,
  error: null,
  conflict: false,
  keyUsed: false,
  count: 0,
  answers: 0,
};
export const TODAY = "2026-12-22";

/** The same group as its share link shows it, with 10.00 of the 30.00 Tom owes paid back. */
export const SHARED_LISBON: SharedSplitGroupResponse = {
  name: LISBON.name,
  currency: LISBON.currency,
  people: LISBON.people.map((p) => ({ id: p.id, name: p.name, hasLeft: p.hasLeft })),
  costs: LISBON.costs.map((c) => ({
    id: c.id,
    what: c.what,
    amount: c.amount,
    paidBy: c.paidBy,
    date: c.date,
    parts: c.parts.map((p) => ({ personId: p.personId, amount: p.amount })),
    original: c.original,
  })),
  payments: [{ id: id(21), from: TOM, to: SAM, amount: 10, date: TODAY }],
};

/** A share link's secret, built here so no token-shaped text sits in the source. */
export const LINK_TOKEN = `${"s".repeat(20)}${"L".repeat(20)}-_7`;
