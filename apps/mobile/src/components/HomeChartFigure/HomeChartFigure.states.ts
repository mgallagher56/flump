import { newHomeChart } from "@flump/api-contract";
import type { HomeChart, HomeChartType } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import type { HomeChartFigureProps } from "./HomeChartFigure";

const data = exampleHomeCharts();

const figure = (type: HomeChartType, change: Partial<HomeChart> = {}): HomeChartFigureProps => {
  const chart = { ...newHomeChart(type, type), ...change };
  return { chart, figures: selectHomeChart(chart, data), testID: type };
};

/** Named prop sets for the dev gallery and the tests (in place of Storybook stories). */
export const homeChartFigureStates = {
  chart: figure("pie"),
  estimate: figure("taxSteps"),
  asTable: figure("line", { view: "table" }),
  nothingCounted: figure("ownAndOwe", {
    leftOut: ["cash", "savings", "investments", "property", "debts", "mortgages"],
  }),
} satisfies Record<string, HomeChartFigureProps>;
