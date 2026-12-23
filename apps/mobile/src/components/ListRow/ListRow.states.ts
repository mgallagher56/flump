import type { ListRowProps } from "./ListRow";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const listRowStates = {
  page: { label: "Pension", icon: "coins", onPress: noop },
  longLabel: { label: "Savings and retirement", icon: "piggy-bank", onPress: noop },
  action: { label: "Sign out", icon: "log-out", onPress: noop, accessibilityRole: "button" },
  noIcon: { label: "This phone", onPress: noop },
  tile: {
    label: "Cards and loans",
    tile: { name: "trending-down", tone: "apricot" },
    onPress: noop,
  },
  /** A row of a list and detail page whose pane is shown (Settings on a wide page). */
  selected: { label: "Preferences", onPress: noop, accessibilityRole: "button", selected: true },
  /** The same list's other rows. */
  notSelected: { label: "This phone", onPress: noop, accessibilityRole: "button", selected: false },
  smallTile: {
    label: "Pension",
    tile: { name: "coins", tone: "teal", size: 24 },
    onPress: noop,
  },
  /** A document to read: what it is and its version under its name. */
  details: {
    label: "Terms of use",
    tile: { name: "file-text", tone: "teal" },
    details: ["Your agreement with Flump", "Version 0.8, 23 December 2026"],
    onPress: noop,
    accessibilityRole: "button",
    end: "chevron-right",
  },
  danger: {
    label: "Delete your account",
    icon: "trash-2",
    tone: "danger",
    onPress: noop,
    accessibilityRole: "button",
    end: "chevron-right",
  },
  busy: { label: "Spreadsheet", details: ["Preparing your file"], busy: true, onPress: noop },
  /** A page the person chose whose area is not open yet (rollout flags). */
  comingSoon: { label: "Savings", icon: "piggy-bank", onPress: noop, badge: "Coming soon" },
} satisfies Record<string, ListRowProps>;
