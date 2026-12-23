import { pounds } from "@flump/copy/pension";
import { YOUR_YEAR, yearBarAmounts, yearBarNote, yearName } from "@flump/copy/yourYear";
import type { YearSummary } from "@flump/finance-engine";
import { CHART_INK, chartColor } from "@repo/ui";
import type { FC } from "react";
import {
  Bar,
  BarChart,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  usePlotArea,
  useYAxisScale,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import { chartBarCursorProps, chartXAxisProps } from "~/features/charts/utils/chartProps";
import { useBelowMd } from "../../../snapshot/useBelowMd";
import { barsWrap, barValue } from "./YearBars.styles";

/**
 * The most years that each fit a name and an amount: on a phone five amounts would touch. Past it
 * only the first and last are named, with their amounts under the names, clear of the other bars.
 */
const MAX_LABELLED_YEARS = { wide: 6, phone: 4 } as const;
/** Room above the bars, and below any under zero, for their amounts. */
const LABEL_ROOM = 24;

/** The axis holds every bar and always zero, below it too when a year was. */
export const yearAxis = (values: ReadonlyArray<number>): [number, number] => {
  const high = Math.max(0, ...values);
  const low = Math.min(0, ...values);
  return high === low ? [0, 1] : [low, high];
};

/** Whether every year is named with its amount above its bar, or only the two ends are. */
export const labelsEveryYear = (count: number, phone: boolean): boolean =>
  count <= (phone ? MAX_LABELLED_YEARS.phone : MAX_LABELLED_YEARS.wide);

/** Each year's amount above its bar, or under one below zero, so no scale has to be read. */
const BarValues: FC<YearBarsProps> = ({ years }) => {
  const plot = usePlotArea();
  const yScale = useYAxisScale();
  if (!plot || !yScale) {
    return null;
  }
  const slot = plot.width / years.length;
  const amounts = yearBarAmounts(
    years.map((y) => y.netWorth),
    slot,
  );
  return (
    <g>
      {years.map((y, i) => {
        const end = yScale(y.netWorth);
        return amounts && typeof end === "number" ? (
          <text
            className={barValue()}
            data-bar-value={y.year}
            fill={CHART_INK.text}
            key={y.year}
            textAnchor="middle"
            x={plot.x + slot * (i + 0.5)}
            y={y.netWorth < 0 ? end + 16 : end - 8}
          >
            {amounts[i]}
          </text>
        ) : null;
      })}
    </g>
  );
};

interface YearTickProps {
  x?: number;
  y?: number;
  payload?: { value: string };
  years: ReadonlyArray<YearSummary>;
}

/** The year, and under this one the month its bar stops at ("to Feb"). */
const YearTick: FC<YearTickProps> = ({ x, y, payload, years }) => {
  const year = years.find((v) => String(v.year) === payload?.value);
  return year ? (
    <text {...chartXAxisProps.tick} data-bar-year={year.year} textAnchor="middle" x={x} y={y}>
      <tspan dy="0.71em" x={x}>
        {year.year}
      </tspan>
      <tspan dy="1.3em" x={x}>
        {yearBarNote(year)}
      </tspan>
    </text>
  ) : null;
};

/** The first or last year of a long run: its name and amount, held to the plot's own edge. */
const EndTick: FC<YearTickProps> = ({ y, payload, years }) => {
  const plot = usePlotArea();
  const year = years.find((v) => String(v.year) === payload?.value);
  if (!plot || !year) {
    return null;
  }
  const isFirst = year === years[0];
  const x = isFirst ? plot.x : plot.x + plot.width;
  const note = yearBarNote(year);
  return (
    <text
      {...chartXAxisProps.tick}
      data-bar-year={year.year}
      textAnchor={isFirst ? "start" : "end"}
      x={x}
      y={y}
    >
      <tspan dy="0.71em" x={x}>
        {note ? `${year.year} ${note}` : year.year}
      </tspan>
      <tspan
        className={barValue()}
        data-bar-value={year.year}
        dy="1.4em"
        fill={CHART_INK.text}
        x={x}
      >
        {pounds(year.netWorth)}
      </tspan>
    </text>
  );
};

export interface YearBarsProps {
  /** Oldest first, and drawn in that order. */
  years: ReadonlyArray<YearSummary>;
}

/**
 * Net worth in the last month recorded each year, side by side. Every bar starts at zero (UX C6), so one below
 * it hangs down, in the same colour: no year is graded. The bars' amounts are written out, so
 * there is no scale or grid.
 */
export const YearBars: FC<YearBarsProps> = ({ years }) => {
  const every = labelsEveryYear(years.length, useBelowMd());
  const [low, high] = yearAxis(years.map((y) => y.netWorth));
  const names = new Map(years.map((y) => [String(y.year), yearName(y)]));
  return (
    <div className={barsWrap()} data-testid="your-year-bars" id="your-year-bars">
      <ResponsiveContainer height="100%" width="100%">
        <BarChart
          barCategoryGap="20%"
          data={years.map((y) => ({ label: String(y.year), netWorth: y.netWorth }))}
          margin={{ top: every ? LABEL_ROOM : 4, right: 0, left: 0, bottom: 0 }}
        >
          <XAxis
            dataKey="label"
            {...chartXAxisProps}
            axisLine={false}
            height={44}
            interval={0}
            tick={every ? <YearTick years={years} /> : <EndTick years={years} />}
            ticks={years
              .filter((_, i) => every || i === 0 || i === years.length - 1)
              .map((y) => String(y.year))}
          />
          <YAxis
            domain={[low, high]}
            hide
            padding={{ bottom: every && low < 0 ? LABEL_ROOM : 0, top: 0 }}
          />
          <Tooltip
            content={
              <ChartTooltip
                labelFormatter={(label) => names.get(String(label)) ?? String(label)}
                swatches={{ netWorth: "area" }}
              />
            }
            cursor={chartBarCursorProps}
          />
          <Bar
            dataKey="netWorth"
            fill={chartColor("primary")}
            isAnimationActive={false}
            maxBarSize={120}
            name={YOUR_YEAR.netWorth}
          />
          {/* Zero, darker when a bar hangs below it, where it is what the bars are read from. */}
          <ReferenceLine stroke={low < 0 ? CHART_INK.text : chartColor("baseline")} y={0} />
          {every ? <BarValues years={years} /> : null}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
