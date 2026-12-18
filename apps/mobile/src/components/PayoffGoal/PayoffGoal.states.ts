import { PAYOFF_GOAL_MORTGAGE_NOTE } from "@flump/finance-engine/debt";
import type { AccountGoalWrites, AppGoal } from "../../data/accountGoals";
import type { PayoffGoalProps } from "./PayoffGoal";

const saved = { status: "saved" } as const;
/** Writes that always land, for the gallery. */
const landingWrites: AccountGoalWrites = {
  add: async () => saved,
  update: async () => saved,
  remove: async () => saved,
};

let keys = 0;
const makeKey = () => `payoff-key-${++keys}`;

const june2027: AppGoal = {
  id: "p1",
  accountId: "card",
  label: null,
  targetAmount: null,
  targetDate: "2027-06-01",
  updatedAt: "2026-12-18T10:00:00.000Z",
};

const base = {
  accountId: "card",
  today: { month: 12, year: 2026 },
  writes: landingWrites,
  makeKey,
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const payoffGoalStates = {
  /** A card with a month set: the payment it takes and the saved payment beside it. */
  withMonth: {
    ...base,
    status: "ready",
    goal: june2027,
    title: "Paid off by June 2027",
    lines: [
      "To clear it by June 2027: about £344 a month for 6 months, with about £64 in interest.",
      "That is £194 a month more than the £150 saved as your payment.",
    ],
  },
  /** A mortgage: the lender note under the figures. */
  mortgage: {
    ...base,
    accountId: "mortgage",
    status: "ready",
    goal: { ...june2027, accountId: "mortgage", targetDate: "2045-06-01" },
    title: "Paid off by June 2045",
    lines: [
      "To clear it by June 2045: about £1,197 a month for 222 months, with about £85,403 in interest.",
      "That is £97 a month more than the £1,100 saved as your payment.",
    ],
    note: PAYOFF_GOAL_MORTGAGE_NOTE,
  },
  /** No month yet: the sentence and "Set a month". */
  noMonth: { ...base, status: "ready", goal: null },
  /** The goals could not be read. */
  error: { ...base, status: "error", goal: null, onRetry: () => {} },
  /** Offline with none read: a line, nothing to press. */
  offline: { ...base, status: "offline", goal: null, offline: true },
} satisfies Record<string, PayoffGoalProps>;
