import { createElement } from "react";
import { SpaceSwitch } from "../SpaceSwitch/SpaceSwitch";
import { spaceSwitchStates } from "../SpaceSwitch/SpaceSwitch.states";
import type { AppHeaderProps } from "./AppHeader";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const appHeaderStates = {
  withMenu: { title: "Accounts", onOpenMenu: noop },
  withOrbs: { title: "Accounts", onOpenMenu: noop, orbArea: "accounts" },
  budgetOrbs: { title: "Budget", onOpenMenu: noop, orbArea: "budget" },
  /** A page with "How this page works" in its bar. */
  withHelp: { title: "Budget", onOpenMenu: noop, orbArea: "budget", help: "budget" },
  /** Help alone, beside the tablet sidebar: the bar is drawn for it. */
  helpOnly: { title: "Home", help: "home" },
  settingsNoOrbs: { title: "Settings", onBack: noop, orbArea: "settings" },
  more: { title: "More" },
  /** The switch with a long business name, cut short so the menu button keeps its room. */
  spaceSwitch: {
    title: "Payments",
    onOpenMenu: noop,
    spaceSwitch: createElement(SpaceSwitch, spaceSwitchStates.longName),
  },
  longTitle: { title: "Savings and retirement", onOpenMenu: noop },
  stacked: { title: "Pension", onBack: noop },
  /**
   * Mortgage estimates (S22 device check): the title always goes to the top of its route's page, so
   * the bar holds only its buttons at any text size. The page is not drawn here.
   */
  titleAlwaysScrolls: {
    title: "Mortgage estimates",
    onBack: noop,
    routeKey: "gallery-mortgage-estimates",
    titleAlwaysScrolls: true,
  },
  /** Money calculators: the page draws the larger title and its orbs, so the bar holds only Back. */
  largeTitle: {
    title: "Money calculators",
    onBack: noop,
    routeKey: "gallery-calculators",
    orbArea: "home",
    largeTitle: true,
  },
} satisfies Record<string, AppHeaderProps>;
