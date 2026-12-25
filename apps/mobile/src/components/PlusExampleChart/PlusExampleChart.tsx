import { newHomeChart } from "@flump/api-contract";
import type { HomeChartType } from "@flump/api-contract";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import { exampleHomeCharts } from "@flump/finance-engine/home-charts-example";
import { useMemo } from "react";
import { HomeChartCard } from "../HomeChartCard/HomeChartCard";

export interface PlusExampleChartProps {
  type: HomeChartType;
}

/** One of Home's charts, drawn from the example household's figures rather than the person's own. */
export function PlusExampleChart({ type }: PlusExampleChartProps) {
  const { chart, figures } = useMemo(() => {
    const example = newHomeChart(type, `plus-${type}`);
    return { chart: example, figures: selectHomeChart(example, exampleHomeCharts()) };
  }, [type]);
  return <HomeChartCard chart={chart} figures={figures} />;
}
