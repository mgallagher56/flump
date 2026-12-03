import type { AppHeaderProps } from "./AppHeader";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const appHeaderStates = {
  withMenu: { title: "Accounts", onOpenMenu: noop },
  withOrbs: { title: "Accounts", onOpenMenu: noop, orbArea: "accounts" },
  budgetOrbs: { title: "Budget", onOpenMenu: noop, orbArea: "budget" },
  settingsNoOrbs: { title: "Settings", onBack: noop, orbArea: "settings" },
  more: { title: "More" },
  longTitle: { title: "Savings and pension", onOpenMenu: noop },
  stacked: { title: "Pension", onBack: noop },
} satisfies Record<string, AppHeaderProps>;
