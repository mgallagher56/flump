import type { AreaTabsProps } from "./AreaTabs";

const noop = () => {};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const areaTabsStates = {
  income: {
    label: "Income pages",
    activeKey: "tax",
    onSelect: noop,
    items: [
      { key: "takeHome", label: "Income" },
      { key: "tax", label: "Self Assessment" },
      { key: "invoicing", label: "Work log and invoicing", shortLabel: "Work log" },
    ],
  },
  /** Four pages, one not open yet: wider than a phone, so the row scrolls. */
  comingSoon: {
    label: "Income pages",
    activeKey: "invoicing",
    onSelect: noop,
    items: [
      { key: "takeHome", label: "Income" },
      { key: "tax", label: "Self Assessment", comingSoon: true },
      { key: "invoicing", label: "Work log and invoicing", shortLabel: "Work log" },
      { key: "business", label: "Business" },
    ],
  },
  onePage: {
    label: "Budget pages",
    activeKey: "budget",
    onSelect: noop,
    items: [{ key: "budget", label: "Budget" }],
  },
} satisfies Record<string, AreaTabsProps>;
