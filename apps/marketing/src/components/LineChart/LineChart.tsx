import { cx } from "@repo/ui/styled-system/css";
import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { baseLine, chart, line, markText, tickText, under } from "./LineChart.styles";

export interface LinePoint {
  x: number;
  y: number;
  /** Written over the point: its amount. */
  mark?: string;
  /** Under the point instead, where the line rises or drops through the place over it. */
  under?: boolean;
}

interface LineChartLine {
  /** Unique in the chart. */
  id: string;
  points: ReadonlyArray<LinePoint>;
  tone: ChartTone;
  /** Solid for what is recorded, broken for an estimate; two broken lines need different ones. */
  dash?: "solid" | "dotted" | "dashed";
}

export interface LineChartProps {
  /** The whole picture in words, for a screen reader. */
  label: string;
  /** The first is filled under. */
  lines: ReadonlyArray<LineChartLine>;
  /** Names along the foot, spread evenly from one side to the other. */
  ticks: ReadonlyArray<string>;
  /** The bottom and top of the scale. Say so beside the chart when the bottom is not 0. */
  min?: number;
  max: number;
  /** Holds each amount until the next point, for amounts that change on a date. */
  step?: boolean;
}

const spot = (index: number, last: number) =>
  index === 0 ? "start" : index === last ? "end" : ("middle" as const);

/** One or two amounts over time as lines on one scale, with the points that matter written on. */
export const LineChart: FC<LineChartProps> = ({
  label,
  lines,
  ticks,
  min = 0,
  max,
  step = false,
}) => {
  const xs = lines.flatMap(({ points }) => points.map(({ x }) => x));
  const from = Math.min(...xs);
  const span = Math.max(...xs) - from || 1;
  const left = (x: number) => ((x - from) / span) * 100;
  const down = (y: number) => 100 - ((y - min) / (max - min)) * 100;
  const path = (points: ReadonlyArray<LinePoint>) =>
    points
      .map(({ x, y }, index) => {
        const [at, height] = [left(x).toFixed(2), down(y).toFixed(2)];
        return index === 0 ? `M${at} ${height}` : step ? `H${at} V${height}` : `L${at} ${height}`;
      })
      .join(" ");
  const first = lines[0];
  const foot = (points: ReadonlyArray<LinePoint>) =>
    `L${left(points.at(-1)?.x ?? from).toFixed(2)} 100 L${left(points[0]?.x ?? from).toFixed(2)} 100 Z`;
  return (
    <svg aria-label={label} className={chart} focusable="false" role="img">
      <svg
        aria-hidden="true"
        height="100%"
        preserveAspectRatio="none"
        viewBox="0 0 100 100"
        width="100%"
        overflow="visible"
      >
        {first && (
          <g className={chartTone({ tone: first.tone })}>
            <path className={under} d={`${path(first.points)} ${foot(first.points)}`} />
          </g>
        )}
        {lines.map(({ id, points, tone, dash = "solid" }) => (
          <path
            className={cx(line({ dash }), chartTone({ tone }))}
            d={path(points)}
            data-line={id}
            key={id}
            vectorEffect="non-scaling-stroke"
          />
        ))}
      </svg>
      <line className={baseLine} x1="0" x2="100%" y1="100%" y2="100%" />
      {lines.flatMap(({ id, points }) =>
        points.flatMap(({ x, y, mark, under: below = false }) =>
          mark
            ? [
                <text
                  className={markText}
                  dy={below ? 20 : -12}
                  key={`${id}-${x}`}
                  textAnchor={left(x) > 60 ? "end" : "start"}
                  x={`${left(x).toFixed(2)}%`}
                  y={`${down(y).toFixed(2)}%`}
                >
                  {mark}
                </text>,
              ]
            : [],
        ),
      )}
      {ticks.map((tick, index) => (
        <text
          className={tickText}
          dy="20"
          key={tick}
          textAnchor={spot(index, ticks.length - 1)}
          x={`${((index / Math.max(1, ticks.length - 1)) * 100).toFixed(2)}%`}
          y="100%"
        >
          {tick}
        </text>
      ))}
    </svg>
  );
};
