import type { QuickActionsMenuProps } from "./QuickActionsMenu";

const noop = () => undefined;
const handlers = { onPageAction: noop, onQuickAction: noop, onChoose: noop, onClose: noop };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const quickActionsMenuStates = {
  /** Accounts: its own "Add account", and the defaults less the one it repeats. */
  withPageActions: {
    pageActions: [{ id: "add-account", label: "Add account" }],
    quickActions: ["addExpense", "checkIn"],
    ...handlers,
  },
  /** Home: no page action, the three defaults. */
  quickActionsOnly: {
    pageActions: [],
    quickActions: ["addExpense", "addAccount", "checkIn"],
    ...handlers,
  },
  /** Four picks, Log work among them. */
  fourPicks: {
    pageActions: [{ id: "add-common", label: "Add common budget items" }],
    quickActions: ["logWork", "addDebt", "addPensionPot", "addSavingsAccount"],
    ...handlers,
  },
  /** An empty saved pick on a page with no action: only "Choose quick actions". */
  chooseOnly: { pageActions: [], quickActions: [], ...handlers },
  /** Inside a business: only what it can add. */
  business: {
    ...handlers,
    pageActions: [
      { id: "business-cost", label: "Add a cost" },
      { id: "business-payment", label: "Add a payment" },
    ],
    quickActions: [],
    onChoose: undefined,
  },
} satisfies Record<string, QuickActionsMenuProps>;
