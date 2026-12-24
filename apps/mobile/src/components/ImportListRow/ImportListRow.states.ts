import type { ImportListRowProps } from "./ImportListRow";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const importListRowStates = {
  readyToReview: {
    received: "20 Dec 2026",
    title: "Easy access saver, December 2026",
    batch: { status: "staged" },
    outcome: "12 monthly balances to review",
    expiry: "This import expires in 3 days.",
    onOpen: noop,
    onDiscard: async () => {},
  },
  changesToReview: {
    received: "18 Dec 2026",
    title: "4 work log entries and 1 draft invoice",
    batch: { status: "staged" },
    outcome: "5 changes to review",
    expiry: "These changes expire today.",
    onOpen: noop,
    onDiscard: async () => {},
  },
  saved: {
    received: "10 Dec 2026",
    title: "Easy access saver, November 2026",
    batch: { status: "committed" },
    outcome: "9 saved",
    onOpen: noop,
  },
  discarded: {
    received: "4 Dec 2026",
    title: "Changes to your records",
    batch: { status: "expired", discardedAt: "2026-12-04T10:00:00.000Z" },
    outcome: "Cleared without saving",
    onOpen: noop,
  },
  undone: {
    received: "2 Dec 2026",
    title: "Accounts and balances",
    batch: { status: "reverted" },
    outcome: "12 monthly balances",
    onOpen: noop,
  },
  expired: {
    received: "1 Nov 2026",
    title: "Accounts and balances",
    batch: { status: "expired" },
    outcome: "Cleared without saving",
    onOpen: noop,
  },
} satisfies Record<string, ImportListRowProps>;
