import type { ClosedAccountsProps } from "./ClosedAccounts";

const onOpenAccount = () => undefined;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const closedAccountsStates = {
  two: {
    onOpenAccount,
    accounts: [
      { id: "saver", name: "Holiday saver", type: "Saving", closedOn: "2026-12-22" },
      { id: "card", name: "Old card", type: "Credit Card", closedOn: "2026-06-03" },
    ],
  },
  /** Nothing closed: nothing drawn. */
  none: { onOpenAccount, accounts: [] },
} satisfies Record<string, ClosedAccountsProps>;
