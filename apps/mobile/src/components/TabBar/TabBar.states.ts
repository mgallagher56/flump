import { TABS } from "../../navigation/navItems";
import { tabItemsFor } from "../../navigation/phoneTabs";
import type { TabBarProps } from "./TabBar";

const noop = () => {};

/**
 * A bar with Accounts picked (Home, Accounts, Budget, Income, More), the default before 12 Dec 2026.
 * "Accounts" is the longest of those labels, so the layout tests measure against this bar.
 */
export const ACCOUNTS_BAR = tabItemsFor(["accounts", "budget", "takeHome"]);

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const tabBarStates = {
  home: { items: TABS, activeKey: "home", onSelect: noop },
  accounts: { items: ACCOUNTS_BAR, activeKey: "accounts", onSelect: noop },
  more: { items: TABS, activeKey: "more", onSelect: noop },
  /** A picked bar: Retirement has the longest label of the pickable tabs. */
  custom: {
    items: tabItemsFor(["retirement", "mortgage", "savings"]),
    activeKey: "retirement",
    onSelect: noop,
  },
  /** An unpicked tab route open (`/accounts`, off the default bar): no tab is current. */
  noneSelected: { items: TABS, activeKey: "", onSelect: noop },
} satisfies Record<string, TabBarProps>;
