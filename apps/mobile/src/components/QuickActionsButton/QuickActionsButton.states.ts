import type { QuickActionsButtonProps } from "./QuickActionsButton";

const noop = () => undefined;
const base = { onQuickAction: noop, onChoose: noop, bottom: 16 };

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const quickActionsButtonStates = {
  /** The plus on its own, as it rests above the tab bar. */
  closed: {
    pageActions: [{ id: "add-account", label: "Add account", onPress: noop }],
    quickActions: ["addExpense", "checkIn"],
    ...base,
  },
  /** Open on Accounts: its own action, then the defaults less the one it repeats. */
  open: {
    pageActions: [{ id: "add-account", label: "Add account", onPress: noop }],
    quickActions: ["addExpense", "checkIn"],
    initiallyOpen: true,
    ...base,
  },
  /** Open on a page with no action of its own. */
  openQuickActionsOnly: {
    pageActions: [],
    quickActions: ["addExpense", "addAccount", "checkIn"],
    initiallyOpen: true,
    ...base,
  },
} satisfies Record<string, QuickActionsButtonProps>;
