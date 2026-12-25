import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { AddChartListProps } from "./AddChartList";

const base = {
  data: exampleHomeCharts(),
  onHome: ["pie"],
  canAdd: () => true,
  isFull: false,
  needsPlus: false,
  onPick: () => undefined,
  onOpenPlan: () => undefined,
} satisfies AddChartListProps;

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const addChartListStates = {
  withPlus: base,
  withoutPlus: { ...base, needsPlus: true, canAdd: (type) => type === "blocks" },
  full: { ...base, isFull: true },
} satisfies Record<string, AddChartListProps>;
