import { createElement } from "react";
import { moreEntries, moreFooterEntries } from "../../navigation/pageSwitches";
import { SpaceSwitch } from "../SpaceSwitch/SpaceSwitch";
import { spaceSwitchStates } from "../SpaceSwitch/SpaceSwitch.states";
import type { SidebarProps } from "./Sidebar";

const noop = () => undefined;
const EARLY_ACCESS = ["pay", "budget", "calculators", "checkIn"] as const;
const base = {
  shown: true,
  // The pages beside it: the gallery's panel shows its canvas there.
  children: null,
  onOpen: noop,
  onSendFeedback: noop,
  onSignOut: noop,
  onQuickAction: noop,
  onChooseQuickActions: noop,
  onRailChange: noop,
};
const menu = {
  pageActions: [{ id: "add-account", label: "Add account", onPress: noop }],
  quickActions: ["addExpense", "checkIn"],
} satisfies SidebarProps["menu"];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sidebarStates = {
  /** The default pages, Accounts current, as in the approved mock-up. */
  defaultPages: {
    entries: moreEntries(null),
    currentKey: "accounts",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    ...base,
  },
  /** Every page on, Pension current: its group starts open. */
  everyPage: {
    entries: moreEntries(["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"], {
      selfEmployed: true,
    }),
    currentKey: "pension",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    ...base,
  },
  /**
   * Early access (rollout flags): Pay, Budget and the calculators open. The chosen pages still to
   * come are left out.
   */
  earlyAccess: {
    entries: moreEntries(null, { features: EARLY_ACCESS }),
    footerPages: moreFooterEntries({ features: EARLY_ACCESS }),
    currentKey: "budget",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    ...base,
  },
  /** Offline, or a page with no plus: no Add. Settings current, no name saved. */
  noAdd: {
    entries: moreEntries(null),
    currentKey: "settings",
    currentAtRoot: true,
    profileName: null,
    menu: null,
    ...base,
  },
  /** The switch, with a long business name, in place of the app's name. */
  spaceSwitch: {
    entries: moreEntries(null, { hasBusiness: true }),
    currentKey: "accounts",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    spaceSwitch: createElement(SpaceSwitch, spaceSwitchStates.longName),
    ...base,
  },
  /** Collapsed to icons, on a page inside an area, with an import waiting and the switch. */
  rail: {
    entries: moreEntries(["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"], {
      hasBusiness: true,
    }),
    footerPages: moreFooterEntries(),
    waitingImports: 2,
    currentKey: "pension",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    spaceSwitch: createElement(SpaceSwitch, spaceSwitchStates.compact),
    rail: true,
    ...base,
  },
  /** Add's menu open on Accounts, beside the sidebar over a scrim. */
  menuOpen: {
    entries: moreEntries(null),
    currentKey: "accounts",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    initiallyMenuOpen: true,
    ...base,
  },
} satisfies Record<string, SidebarProps>;
