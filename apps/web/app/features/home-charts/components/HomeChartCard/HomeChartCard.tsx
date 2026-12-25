import type { HomeChart } from "@flump/api-contract";
import { HOME_CHART_NAMES, HOME_CHARTS, homeChartWords } from "@flump/copy/homeCharts";
import type { HomeChartFigures } from "@flump/finance-engine/home-charts";
import { Ellipsis, EyeOff, SlidersHorizontal } from "@flump/icons/web";
import { Card, Icon, IconButton, IconTile, Menu } from "@repo/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import type { FC } from "react";
import { HOME_CHART_ICONS } from "../../homeChartIcons";
import { HomeChartFigure } from "../HomeChartFigure/HomeChartFigure";
import { cardOptions, cardStamp, chartCard } from "./HomeChartCard.styles";

export interface HomeChartCardProps {
  chart: HomeChart;
  figures: HomeChartFigures;
  /** Full width whatever the person chose: no other half-width chart sits beside it. */
  isAlone: boolean;
  /** The chart is first or last, so it cannot move that way. */
  isFirst: boolean;
  isLast: boolean;
  onChange: () => void;
  onMove: (offset: -1 | 1) => void;
  onTakeOff: () => void;
}

export const optionsButtonId = (chartId: string): string => `home-chart-${chartId}-options`;

/** One chart on Home, with the menu that changes, moves or takes it off. */
export const HomeChartCard: FC<HomeChartCardProps> = ({
  chart,
  figures,
  isAlone,
  isFirst,
  isLast,
  onChange,
  onMove,
  onTakeOff,
}) => {
  const id = `home-chart-${chart.id}`;
  const title = homeChartWords(chart, figures)?.title ?? HOME_CHART_NAMES[chart.type].name;
  return (
    <Card
      as="li"
      className={chartCard({ width: isAlone ? "full" : chart.width })}
      data-testid={id}
      grain="standard"
      id={id}
    >
      <div className={cardStamp()}>
        <IconTile {...HOME_CHART_ICONS[chart.type]} />
      </div>
      <div className={cardOptions()}>
        <Menu
          align="end"
          aria-label={HOME_CHARTS.menu(title)}
          id={`${id}-menu`}
          items={[
            {
              id: `${id}-change`,
              label: HOME_CHARTS.change,
              icon: SlidersHorizontal,
              onSelect: onChange,
            },
            {
              id: `${id}-up`,
              label: HOME_CHARTS.moveUp,
              icon: ChevronUp,
              disabled: isFirst,
              onSelect: () => onMove(-1),
            },
            {
              id: `${id}-down`,
              label: HOME_CHARTS.moveDown,
              icon: ChevronDown,
              disabled: isLast,
              onSelect: () => onMove(1),
            },
            { type: "separator", id: `${id}-separator` },
            { id: `${id}-take-off`, label: HOME_CHARTS.takeOff, icon: EyeOff, onSelect: onTakeOff },
          ]}
          trigger={
            <IconButton
              data-testid={optionsButtonId(chart.id)}
              id={optionsButtonId(chart.id)}
              label={HOME_CHARTS.menu(title)}
              size="md"
            >
              <Icon icon={Ellipsis} size="sm" />
            </IconButton>
          }
        />
      </div>
      <HomeChartFigure chart={chart} figures={figures} id={id} options />
    </Card>
  );
};
