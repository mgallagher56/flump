import type { HomeChart } from "@flump/api-contract";
import {
  HOME_CHART_EMPTY,
  HOME_CHART_NAMES,
  HOME_CHARTS,
  homeChartWords,
} from "@flump/copy/homeCharts";
import type { HomeChartFigures } from "@flump/finance-engine/home-charts";
import { ChartFigure, Heading, StatusBadge } from "@repo/ui";
import type { FC } from "react";
import { ChartDataRow } from "~/components/charts/ChartDataRow/ChartDataRow";
import { UnverifiedEstimateBadge } from "~/features/tax/components/UnverifiedEstimateBadge/UnverifiedEstimateBadge";
import { HomeChartDrawing } from "../HomeChartDrawing/HomeChartDrawing";
import { HomeChartTable } from "../HomeChartTable/HomeChartTable";
import {
  figureEmpty,
  figureEmptyText,
  figureRoot,
  figureStack,
  figureTable,
} from "./HomeChartFigure.styles";

export interface HomeChartFigureProps {
  chart: HomeChart;
  figures: HomeChartFigures;
  id: string;
  /** Leave room in the heading for the card's options button. */
  options?: boolean;
  headingLevel?: "h2" | "h3";
}

/** The rows a card in Table view shows before its button for the rest. */
const TABLE_ROWS = 8;

/** A chart with its title, note, caution and data, as its card and the editor's preview show it. */
export const HomeChartFigure: FC<HomeChartFigureProps> = ({
  chart,
  figures,
  id,
  options = false,
  headingLevel = "h3",
}) => {
  const words = homeChartWords(chart, figures);
  if (!words) {
    return (
      <div className={figureEmpty({ options })} data-testid={`${id}-empty`} id={`${id}-empty`}>
        <Heading as={headingLevel} size="sm">
          {HOME_CHART_NAMES[chart.type].name}
        </Heading>
        <p className={figureEmptyText()}>
          {figures.kind === "empty" ? HOME_CHART_EMPTY[figures.need] : null}
        </p>
      </div>
    );
  }
  const badge =
    words.badge === "unverified" ? (
      <UnverifiedEstimateBadge id={id} />
    ) : words.badge === "estimate" ? (
      <StatusBadge size="sm" variant="neutral">
        {HOME_CHARTS.estimate}
      </StatusBadge>
    ) : null;
  if (chart.view === "table") {
    return (
      <div className={figureStack()}>
        <div className={figureEmpty({ options })}>
          <Heading as={headingLevel} size="sm">
            {words.title}
          </Heading>
          <p className={figureEmptyText()}>{words.note}</p>
        </div>
        {badge ? <div>{badge}</div> : null}
        <div className={figureTable()}>
          <HomeChartTable caption={words.title} id={id} limit={TABLE_ROWS} table={words.table} />
        </div>
      </div>
    );
  }
  return (
    <div className={figureStack()}>
      <ChartFigure
        className={figureRoot({ options })}
        headingLevel={headingLevel}
        notice={badge}
        summary={words.note}
        title={words.title}
      >
        <HomeChartDrawing figures={figures} table={words.table} />
      </ChartFigure>
      <ChartDataRow
        note={words.foot}
        table={<HomeChartTable caption={words.title} id={id} table={words.table} />}
        tableName={words.title}
      />
    </div>
  );
};
