import type { ClosedAccountsProps } from "./ClosedAccounts";

const onOpenAccount = () => undefined;
const onReopen = async () => ({ status: "saved" }) as const;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const closedAccountsStates = {
  two: {
    onOpenAccount,
    onReopen,
    accounts: [
      { id: "saver", name: "Holiday saver", type: "Saving", closedOn: "2026-12-22" },
      { id: "card", name: "Old card", type: "Credit Card", closedOn: "2026-06-03" },
    ],
  },
  /** With no connection: the rows still open, and none can be reopened. */
  offline: {
    onOpenAccount,
    accounts: [{ id: "saver", name: "Holiday saver", type: "Saving", closedOn: "2026-12-22" }],
  },
  /** Nothing closed: nothing drawn. */
  none: { onOpenAccount, accounts: [] },
} satisfies Record<string, ClosedAccountsProps>;
