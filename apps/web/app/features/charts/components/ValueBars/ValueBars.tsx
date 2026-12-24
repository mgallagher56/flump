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
import { chartBarCursorProps, chartXAxisProps } from "../../utils/chartProps";
import { ChartTooltip } from "../ChartTooltip/ChartTooltip";
import { barsWrap, barValue } from "./ValueBars.styles";

/** Room above the bars, and below any under zero, for their amounts. */
const LABEL_ROOM = 24;
/** Room under the plot for a name, and a note or an amount below it. */
const NAME_ROOM = 52;

export interface ValueBar {
  id: string;
  /** Under the bar ("Dec"). */
  label: string;
  /** Under the label ("so far"). */
  note?: string;
  /** In the tooltip ("December 2026 so far"). */
  name: string;
  /** Null draws no bar and no amount: there is no figure, which is not zero. */
  value: number | null;
}

/** How the amounts are written, so this chart holds no currency of its own. */
interface ValueBarAmounts {
  whole: (value: number | null) => string;
  /** One amount for each bar, or null where they do not fit slots this wide. */
  fitted: (values: ReadonlyArray<number | null>, slot: number) => ReadonlyArray<string> | null;
}

export interface ValueBarsProps {
  /** Oldest first, and drawn in that order. */
  bars: ReadonlyArray<ValueBar>;
  amounts: ValueBarAmounts;
  /** Names the amount in the tooltip ("Net worth"). */
  seriesName: string;
  /** The exact amount in the tooltip, where the bars round it. */
  exact?: (value: number) => string;
  /**
   * With more bars than this, or where the amounts do not fit, only the first and last are named,
   * with their amounts under the names, clear of the other bars.
   */
  maxNamed: number;
  id: string;
}

/** The axis holds every bar and always zero, below it too when a value was. */
export const barAxis = (values: ReadonlyArray<number | null>): [number, number] => {
  const known = values.map((v) => v ?? 0);
  const high = Math.max(0, ...known);
  const low = Math.min(0, ...known);
  return high === low ? [0, 1] : [low, high];
};

type LabelProps = Pick<ValueBarsProps, "bars" | "amounts" | "maxNamed">;

const USUAL_ROOT_SIZE = 16;

/** How much larger than usual the person's text is, as the amounts are sized in rem. */
const textScale = () =>
  Number.parseFloat(getComputedStyle(document.documentElement).fontSize) / USUAL_ROOT_SIZE || 1;

/** Each bar's slot, and its amount where every bar can be named. */
const useSlots = ({ bars, amounts, maxNamed }: LabelProps) => {
  const plot = usePlotArea();
  if (!plot) {
    return null;
  }
  const slot = plot.width / bars.length;
  const written =
    bars.length <= maxNamed
      ? amounts.fitted(
          bars.map((b) => b.value),
          slot / textScale(),
        )
      : null;
  return { plot, slot, written };
};

/** Each amount above its bar, or under one below zero, so no scale has to be read. */
const BarValues: FC<LabelProps> = (props) => {
  const slots = useSlots(props);
  const yScale = useYAxisScale();
  if (!slots?.written || !yScale) {
    return null;
  }
  const { plot, slot, written } = slots;
  return (
    <g>
      {props.bars.map((bar, i) => {
        const end = bar.value === null ? undefined : yScale(bar.value);
        return typeof end === "number" ? (
          <text
            className={barValue()}
            data-bar-value={bar.id}
            fill={CHART_INK.text}
            key={bar.id}
            textAnchor="middle"
            x={plot.x + slot * (i + 0.5)}
            y={(bar.value ?? 0) < 0 ? end + 16 * textScale() : end - 8}
          >
            {written[i]}
          </text>
        ) : null;
      })}
    </g>
  );
};

interface BarTickProps extends LabelProps {
  x?: number;
  y?: number;
  payload?: { value: string };
}

/**
 * A bar's name, and its note under that. Where not every bar can be named, the first and last hold
 * to the plot's own edges, each with its amount.
 */
const BarTick: FC<BarTickProps> = ({ x, y, payload, ...props }) => {
  const slots = useSlots(props);
  const index = props.bars.findIndex((b) => b.id === payload?.value);
  const bar = props.bars[index];
  if (!slots || !bar) {
    return null;
  }
  if (slots.written) {
    return (
      <text {...chartXAxisProps.tick} data-bar-name={bar.id} textAnchor="middle" x={x} y={y}>
        <tspan dy="0.71em" x={x}>
          {bar.label}
        </tspan>
        <tspan dy="1.3em" x={x}>
          {bar.note}
        </tspan>
      </text>
    );
  }
  const isFirst = index === 0;
  if (!isFirst && index < props.bars.length - 1) {
    return null;
  }
  const edge = isFirst ? slots.plot.x : slots.plot.x + slots.plot.width;
  return (
    <text
      {...chartXAxisProps.tick}
      data-bar-name={bar.id}
      textAnchor={isFirst ? "start" : "end"}
      x={edge}
      y={y}
    >
      <tspan dy="0.71em" x={edge}>
        {bar.note ? `${bar.label} ${bar.note}` : bar.label}
      </tspan>
      <tspan
        className={barValue()}
        data-bar-value={bar.id}
        dy="1.4em"
        fill={CHART_INK.text}
        x={edge}
      >
        {props.amounts.whole(bar.value)}
      </tspan>
    </text>
  );
};

/**
 * Amounts side by side, one bar each. Every bar starts at zero (UX C6), so one below it hangs down,
 * in the same colour: none is graded. The amounts are written out, so there is no scale or grid.
 */
export const ValueBars: FC<ValueBarsProps> = ({
  bars,
  amounts,
  seriesName,
  exact,
  maxNamed,
  id,
}) => {
  const labels = { bars, amounts, maxNamed };
  const scale = textScale();
  const labelRoom = LABEL_ROOM * scale;
  const every = bars.length <= maxNamed;
  const [low, high] = barAxis(bars.map((b) => b.value));
  const names = new Map(bars.map((b) => [b.id, b.name]));
  return (
    <div className={barsWrap()} data-testid={id} id={id}>
      <ResponsiveContainer height="100%" width="100%">
        <BarChart
          barCategoryGap="20%"
          data={bars.map((b) => ({ id: b.id, value: b.value }))}
          margin={{ top: every ? labelRoom : 4, right: 0, left: 0, bottom: 0 }}
        >
          <XAxis
            dataKey="id"
            {...chartXAxisProps}
            axisLine={false}
            height={NAME_ROOM * scale}
            interval={0}
            tick={<BarTick {...labels} />}
          />
          <YAxis
            domain={[low, high]}
            hide
            padding={{ bottom: every && low < 0 ? labelRoom : 0, top: 0 }}
          />
          <Tooltip
            content={
              <ChartTooltip
                labelFormatter={(label) => names.get(String(label)) ?? String(label)}
                swatches={{ value: "area" }}
                valueFormatter={
                  exact ? (value) => (value === null ? undefined : exact(value)) : undefined
                }
              />
            }
            cursor={chartBarCursorProps}
          />
          <Bar
            dataKey="value"
            fill={chartColor("primary")}
            isAnimationActive={false}
            maxBarSize={120}
            name={seriesName}
          />
          {/* Zero, darker when a bar hangs below it, where it is what the bars are read from. */}
          <ReferenceLine stroke={low < 0 ? CHART_INK.text : chartColor("baseline")} y={0} />
          {every ? <BarValues {...labels} /> : null}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};
