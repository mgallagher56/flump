import { HOME_CHART_TYPES, newHomeChart } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { HomeChartDrawingProps } from "./HomeChartDrawing";

const data = exampleHomeCharts();

/** Every kind of chart from the example figures, for the dev gallery and the tests. */
export const homeChartDrawingStates: Record<string, HomeChartDrawingProps> = Object.fromEntries(
  HOME_CHART_TYPES.map((type) => [
    type,
    { figures: selectHomeChart(newHomeChart(type, type), data), testID: type },
  ]),
);
