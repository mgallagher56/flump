import type { FC } from "react";
import { chartTone } from "../../utils/chartTone";
import type { ChartTone } from "../../utils/chartTone";
import { formatGbp } from "../../utils/pounds";
import { barFill, markText, plot, targetLine, tickText, zeroLine } from "./BarChart.styles";

export interface ChartBar {
  /** Unique in the chart: a day, a month, a tax year. Written under the bar. */
  name: string;
  /** From £0 up. */
  value: number;
  /** The words over the bar: its amount. Leave it out where there is no room. */
  mark?: string;
  /** Paler: an earlier year, or an estimate beside a figure for now. */
  faint?: boolean;
}

export interface BarChartProps {
  /** Names the picture for a screen reader. */
  label: string;
  bars: ReadonlyArray<ChartBar>;
  tone?: ChartTone;
  /** How a screen reader hears a value; whole pounds unless told otherwise. */
  format?: (value: number) => string;
  /** What the full height stands for, so charts side by side share a scale. The tallest bar if not given. */
  max?: number;
  /** A dashed line across the bars, with its name and amount written over it. */
  target?: { value: number; label: string };
  /** `ends` writes only the first and last names, for a run too long to name every bar. */
  names?: "all" | "ends";
  /** Said in place of every bar's value, for a long run that one sentence describes. */
  summary?: string;
  /** Takes the spare height of a flex column. */
  grow?: boolean;
}

const pct = (value: number) => `${value.toFixed(2)}%`;

/** Where each bar starts and how wide it is: a gap of 4% of the width, less in a long run. */
function columns(count: number) {
  const gap = Math.min(4, 24 / count);
  const width = (100 - gap * (count - 1)) / count;
  return { width, at: (index: number) => index * (width + gap) };
}

/**
 * Upright bars from £0, with an optional amount over each bar and an optional target line. Heights
 * and words come from the same values. It is one image to a screen reader, which hears every bar,
 * or the summary, and the target.
 */
export const BarChart: FC<BarChartProps> = ({
  label,
  bars,
  tone = "teal",
  format = formatGbp,
  max,
  target,
  names = "all",
  summary,
  grow = false,
}) => {
  const top = max ?? Math.max(target?.value ?? 0, ...bars.map((bar) => bar.value));
  const heightOf = (value: number) => (top > 0 ? (value / top) * 100 : 0);
  const { width, at } = columns(bars.length);
  const last = bars.length - 1;
  const words = summary ?? bars.map((bar) => `${bar.name} ${format(bar.value)}`).join(", ");
  return (
    <svg
      aria-label={`${label}: ${words}${target ? `. ${target.label}` : ""}`}
      className={plot({ grow })}
      focusable="false"
      role="img"
    >
      {bars.map((bar, index) => {
        const height = heightOf(bar.value);
        const middle = pct(at(index) + width / 2);
        const isEnd = index === 0 || index === last;
        const anchor = names === "all" ? "middle" : index === 0 ? "start" : "end";
        const tickAt = { middle, start: pct(at(index)), end: pct(at(index) + width) }[anchor];
        return (
          <g key={bar.name}>
            {/* Twice as tall as its frame, which cuts it off at £0: only the top corners round. */}
            <svg
              aria-hidden="true"
              className={chartTone({ tone })}
              data-bar={bar.name}
              height={pct(height)}
              width={pct(width)}
              x={pct(at(index))}
              y={pct(100 - height)}
            >
              <rect className={barFill({ faint: bar.faint })} height="200%" rx="6" width="100%" />
            </svg>
            {bar.mark && (
              <text
                className={markText}
                dy="-6"
                textAnchor="middle"
                x={middle}
                y={pct(100 - height)}
              >
                {bar.mark}
              </text>
            )}
            {(names === "all" || isEnd) && (
              <text className={tickText} dy="20" textAnchor={anchor} x={tickAt} y="100%">
                {bar.name}
              </text>
            )}
          </g>
        );
      })}
      <line className={zeroLine} x1="0" x2="100%" y1="100%" y2="100%" />
      {target && (
        <g data-target="">
          <line
            className={targetLine}
            x1="0"
            x2="100%"
            y1={pct(100 - heightOf(target.value))}
            y2={pct(100 - heightOf(target.value))}
          />
          <text className={markText} dy="-8" x="0" y={pct(100 - heightOf(target.value))}>
            {target.label}
          </text>
        </g>
      )}
    </svg>
  );
};
