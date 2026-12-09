import { TABS } from "../../navigation/navItems";
import { tabItemsFor } from "../../navigation/phoneTabs";
import type { TabBarProps } from "./TabBar";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const tabBarStates = {
  home: { items: TABS, activeKey: "home", onSelect: noop },
  accounts: { items: TABS, activeKey: "accounts", onSelect: noop },
  more: { items: TABS, activeKey: "more", onSelect: noop },
  /** A picked bar: Retirement has the longest label of the pickable tabs. */
  custom: {
    items: tabItemsFor(["retirement", "mortgage", "savings"]),
    activeKey: "retirement",
    onSelect: noop,
  },
  /** An unpicked tab route open (`/accounts` with Accounts off the bar): no tab is current. */
  noneSelected: { items: TABS, activeKey: "", onSelect: noop },
} satisfies Record<string, TabBarProps>;
