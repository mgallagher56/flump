import { newHomeChart } from "@flump/api-contract";
import type { HomeChartType } from "@flump/api-contract";
import { HOME_CHART_EMPTY, HOME_CHART_NAMES } from "@flump/copy/homeCharts";
import { selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartData, HomeChartFigures } from "@flump/finance-engine/home-charts";
import { IconTile } from "@repo/ui";
import { homeChartScene } from "@repo/ui/home-charts";
import { useMemo } from "react";
import type { FC } from "react";
import { HOME_CHART_ICONS } from "../../homeChartIcons";
import { SceneMarks } from "../HomeChartDrawing/HomeChartDrawing";
import { kindHint, kindName, kindPicture } from "./ChartKind.styles";

const PICTURE_WIDTH = 340;
/** Wide enough for the dates to sit along a line. */
const DATES_WIDTH = 700;

interface PictureProps {
  type: HomeChartType;
  figures: HomeChartFigures;
}

/** The person's own figures drawn small, or the chart's stamp while it has none. */
const Picture: FC<PictureProps> = ({ type, figures }) => {
  const scene = useMemo(
    () =>
      homeChartScene(figures, {
        width: type === "datesAhead" ? DATES_WIDTH : PICTURE_WIDTH,
        textScale: 1,
      }),
    [type, figures],
  );
  return (
    <span aria-hidden="true" className={kindPicture()}>
      {scene && scene.height > 0 ? (
        <svg
          aria-hidden="true"
          focusable="false"
          height="88"
          width="100%"
          viewBox={`-4 -4 ${scene.width + 8} ${scene.height + 8}`}
        >
          <SceneMarks scene={scene} />
        </svg>
      ) : (
        <IconTile {...HOME_CHART_ICONS[type]} />
      )}
    </span>
  );
};

export interface ChartKindProps {
  type: HomeChartType;
  data: HomeChartData;
}

/** One kind of chart in the list for adding one: its picture, and what it shows or still needs. */
export const ChartKind: FC<ChartKindProps> = ({ type, data }) => {
  const figures = useMemo(() => selectHomeChart(newHomeChart(type, type), data), [type, data]);
  const { name, hint } = HOME_CHART_NAMES[type];
  // Figures the chart leaves out to begin with are there to be counted, so nothing is missing.
  const need = figures.kind === "empty" && figures.need !== "leftOut" ? figures.need : null;
  return (
    <>
      <Picture figures={figures} type={type} />
      <span className={kindName()}>{name}</span>
      <span className={kindHint()}>{need ? HOME_CHART_EMPTY[need] : hint}</span>
    </>
  );
};
