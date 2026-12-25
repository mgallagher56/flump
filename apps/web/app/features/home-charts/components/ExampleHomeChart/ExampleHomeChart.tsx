import { newHomeChart } from "@flump/api-contract";
import type { HomeChartType } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { useMemo } from "react";
import type { FC } from "react";
import { HomeChartFigure } from "../HomeChartFigure/HomeChartFigure";

export interface ExampleHomeChartProps {
  type: HomeChartType;
  id: string;
  headingLevel?: "h2" | "h3";
}

/** One of Home's charts, drawn from the example household's figures rather than the person's own. */
export const ExampleHomeChart: FC<ExampleHomeChartProps> = ({ type, id, headingLevel }) => {
  const chart = useMemo(() => newHomeChart(type, id), [type, id]);
  const figures = useMemo(() => selectHomeChart(chart, exampleHomeCharts()), [chart]);
  return <HomeChartFigure chart={chart} figures={figures} headingLevel={headingLevel} id={id} />;
};
