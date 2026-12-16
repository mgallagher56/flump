import { moreEntries, moreFooterEntries } from "../../navigation/pageSwitches";
import type { SidebarProps } from "./Sidebar";

const noop = () => undefined;
const NO_BAR: ReadonlySet<string> = new Set();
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
};
const menu = {
  pageActions: [{ id: "add-account", label: "Add account", onPress: noop }],
  quickActions: ["addExpense", "checkIn"],
} satisfies SidebarProps["menu"];

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const sidebarStates = {
  /** The default pages, Accounts current, as in the approved mock-up. */
  defaultPages: {
    entries: moreEntries(null, NO_BAR),
    currentKey: "accounts",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    ...base,
  },
  /** Every page on, Pension current: its group starts open. */
  everyPage: {
    entries: moreEntries(
      ["accounts", "budget", "debt", "savings", "pension", "mortgage", "tax"],
      NO_BAR,
      { selfEmployed: true },
    ),
    currentKey: "pension",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    ...base,
  },
  /**
   * Early access (rollout flags): Pay, Budget and the calculators open. The chosen pages still to
   * come stay listed, marked "Coming soon" (owner choice, 16 December 2026).
   */
  earlyAccess: {
    entries: moreEntries(null, NO_BAR, { features: EARLY_ACCESS }),
    footerPages: moreFooterEntries(NO_BAR, { features: EARLY_ACCESS }),
    currentKey: "budget",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    ...base,
  },
  /** Offline, or a page with no plus: no Add. Settings current, no name saved. */
  noAdd: {
    entries: moreEntries(null, NO_BAR),
    currentKey: "settings",
    currentAtRoot: true,
    profileName: null,
    menu: null,
    ...base,
  },
  /** Add's menu open on Accounts, beside the sidebar over a scrim. */
  menuOpen: {
    entries: moreEntries(null, NO_BAR),
    currentKey: "accounts",
    currentAtRoot: true,
    profileName: "Sam Taylor",
    menu,
    initiallyMenuOpen: true,
    ...base,
  },
} satisfies Record<string, SidebarProps>;
