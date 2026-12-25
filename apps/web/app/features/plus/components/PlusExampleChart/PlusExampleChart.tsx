import type { HomeChartType } from "@flump/api-contract";
import { HOME_CHART_NAMES } from "@flump/copy/homeChartNames";
import { Card, Heading, IconTile } from "@repo/ui";
import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import type { ExampleHomeChartProps } from "~/features/home-charts/components/ExampleHomeChart/ExampleHomeChart";
import { cardStamp } from "~/features/home-charts/components/HomeChartCard/HomeChartCard.styles";
import { HOME_CHART_ICONS } from "~/features/home-charts/homeChartIcons";
import { useLateComponent } from "~/hooks/useLateComponent";
import { chartName, chartRoom } from "./PlusExampleChart.styles";

/** What the card shows when the chart's file cannot be fetched. */
const ChartName: FC<ExampleHomeChartProps> = ({ type, headingLevel = "h3" }) => (
  <Heading as={headingLevel} className={chartName()} size="sm">
    {HOME_CHART_NAMES[type].name}
  </Heading>
);

const loadExample = () =>
  import("~/features/home-charts/fetchExampleHomeChart")
    .then((module) => module.fetchExampleHomeChart())
    .catch(() => ChartName);

export interface PlusExampleChartProps {
  type: HomeChartType;
  headingLevel?: "h2" | "h3";
  className?: string;
}

/** A real Home chart of an example household. It is fetched once the page has drawn. */
export const PlusExampleChart: FC<PlusExampleChartProps> = ({ type, headingLevel, className }) => {
  const { Late } = useLateComponent<FC<ExampleHomeChartProps>>(() => null, loadExample);
  const id = `plus-chart-${type}`;
  return (
    <Card grain="standard" className={cx(chartRoom(), className)} data-testid={id} id={id}>
      <div className={cardStamp()}>
        <IconTile {...HOME_CHART_ICONS[type]} />
      </div>
      {Late ? <Late headingLevel={headingLevel} id={`${id}-figure`} type={type} /> : null}
    </Card>
  );
};
