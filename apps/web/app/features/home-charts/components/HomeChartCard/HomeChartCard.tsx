import type { HomeChart } from "@flump/api-contract";
import { HOME_CHART_NAMES, HOME_CHARTS, homeChartWords } from "@flump/copy/homeCharts";
import type { HomeChartFigures } from "@flump/finance-engine/home-charts";
import { Ellipsis, EyeOff, SlidersHorizontal } from "@flump/icons/web";
import { Card, Icon, IconButton, IconTile, Menu } from "@repo/ui";
import type { FC } from "react";
import { HOME_CHART_ICONS } from "../../homeChartIcons";
import { HomeChartFigure } from "../HomeChartFigure/HomeChartFigure";
import { cardOptions, cardStamp, chartCard } from "./HomeChartCard.styles";

export interface HomeChartCardProps {
  chart: HomeChart;
  figures: HomeChartFigures;
  /** Its own menu rests while the page is changed. */
  hasMenu?: boolean;
  onChange: () => void;
  onTakeOff: () => void;
}

const optionsButtonId = (chartId: string): string => `home-chart-${chartId}-options`;

/** One chart on Home, with the menu that changes it or takes it off. */
export const HomeChartCard: FC<HomeChartCardProps> = ({
  chart,
  figures,
  hasMenu = true,
  onChange,
  onTakeOff,
}) => {
  const id = `home-chart-${chart.id}`;
  const title = homeChartWords(chart, figures)?.title ?? HOME_CHART_NAMES[chart.type].name;
  return (
    <Card className={chartCard()} data-testid={id} grain="standard" id={id}>
      <div className={cardStamp()}>
        <IconTile {...HOME_CHART_ICONS[chart.type]} />
      </div>
      {hasMenu ? (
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
                id: `${id}-take-off`,
                label: HOME_CHARTS.takeOff,
                icon: EyeOff,
                onSelect: onTakeOff,
              },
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
      ) : null}
      <HomeChartFigure chart={chart} figures={figures} id={id} options />
    </Card>
  );
};
