import type { CloseAccountProps } from "./CloseAccount";

const base = {
  accountName: "Holiday saver",
  closedOn: null,
  onSetClosed: async () => ({ status: "saved" }) as const,
} satisfies CloseAccountProps;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const closeAccountStates = {
  /** An open account: the button, which asks first. */
  open: base,
  /** Shared with the household: the question says that closing ends the sharing. */
  shared: { ...base, sharedWithHousehold: true },
  /** Closed: when it closed, what is kept, and the way back. */
  closed: { ...base, closedOn: "2026-12-22" },
  /** Pressed: its label says so until the answer comes, which here never does. */
  reopening: { ...base, closedOn: "2026-12-22", onSetClosed: () => new Promise<never>(() => {}) },
  /** Pressed: refused, with the reason under the button. */
  refused: {
    ...base,
    closedOn: "2026-12-22",
    onSetClosed: async () => ({ status: "failed", kind: "unavailable" }) as const,
  },
  /** Closed, with no connection: the line alone. */
  closedOffline: { ...base, closedOn: "2026-12-22", offered: false },
} satisfies Record<string, CloseAccountProps>;
