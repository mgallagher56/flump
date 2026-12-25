import { homeChartFigureStates } from "../HomeChartFigure/HomeChartFigure.states";
import type { HomeChartCardProps } from "./HomeChartCard";

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const homeChartCardStates = {
  chart: { ...homeChartFigureStates.chart, onOptions: () => undefined },
  offline: homeChartFigureStates.chart,
  nothingCounted: { ...homeChartFigureStates.nothingCounted, onOptions: () => undefined },
} satisfies Record<string, HomeChartCardProps>;
