import { homeChartChoices, resolveHomeCharts } from "@flump/api-contract";
import type { HomeChart, HomeChartWidth, SavedHomeCharts } from "@flump/api-contract";
import { homeChartWords } from "@flump/copy/homeCharts";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartData, HomeChartFigures } from "@flump/finance-engine/home-charts";

/** A chart's place on Home, known before its figures are, so nothing moves when they arrive. */
export interface HomeChartPlace {
  id: string;
  width: HomeChartWidth;
  /** Whether it is drawn: a default chart with nothing to draw yet is not. */
  isShown: boolean;
}

export interface HomeChartOnHome extends HomeChartPlace {
  chart: HomeChart;
  figures: HomeChartFigures;
  showsEstimate: boolean;
}

const hasFiguresIn = (data: HomeChartData) => (chart: HomeChart) =>
  selectHomeChart(chart, data).kind !== "empty";

/** Every change the person can make to their charts, with these figures. */
export const chartChoices = (saved: SavedHomeCharts, canCustomise: boolean, data: HomeChartData) =>
  homeChartChoices(saved, canCustomise, hasFiguresIn(data));

/** The person's charts in order, drawn or not. */
export function chartsOnHome(
  saved: SavedHomeCharts,
  canCustomise: boolean,
  data: HomeChartData,
): Array<HomeChartOnHome> {
  const shown = new Set(chartChoices(saved, canCustomise, data).charts.map(({ id }) => id));
  return resolveHomeCharts(saved, canCustomise).map((chart) => {
    const figures = selectHomeChart(chart, data);
    return {
      id: chart.id,
      width: chart.width,
      isShown: shown.has(chart.id),
      chart,
      figures,
      showsEstimate: Boolean(homeChartWords(chart, figures)?.badge),
    };
  });
}
