import type { ArrangeListProps } from "./ArrangeList";

const base = {
  items: [
    { key: "savings", name: "Savings", icon: "piggy-bank", tone: "sage", canChange: true },
    { key: "billsAhead", name: "Bills ahead", icon: "calendar", tone: "rose", canChange: true },
    { key: "chart:pie", name: "Pie", icon: "chart-pie", tone: "rose", canChange: true },
  ],
  onMove: () => undefined,
  onChoose: () => undefined,
  onTakeOff: () => undefined,
} satisfies ArrangeListProps;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const arrangeListStates = {
  mixed: base,
  chartKept: {
    ...base,
    items: base.items.map((item) => ({ ...item, canChange: item.key !== "chart:pie" })),
  },
} satisfies Record<string, ArrangeListProps>;
