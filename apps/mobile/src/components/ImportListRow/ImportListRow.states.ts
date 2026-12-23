import type { ImportListRowProps } from "./ImportListRow";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const importListRowStates = {
  readyToReview: {
    received: "20 Dec 2026",
    holds: "Easy access saver, December 2026",
    status: "staged",
    outcome: "12 monthly balances to review",
    expiry: "This import expires in 3 days.",
    onOpen: noop,
  },
  changesToReview: {
    received: "18 Dec 2026",
    status: "staged",
    outcome: "5 changes to review",
    expiry: "These changes expire today.",
    onOpen: noop,
  },
  saved: { received: "10 Dec 2026", status: "committed", outcome: "9 saved", onOpen: noop },
  undone: {
    received: "2 Dec 2026",
    status: "reverted",
    outcome: "12 monthly balances",
    onOpen: noop,
  },
  expired: {
    received: "1 Nov 2026",
    status: "expired",
    outcome: "Cleared without saving",
    onOpen: noop,
  },
} satisfies Record<string, ImportListRowProps>;
