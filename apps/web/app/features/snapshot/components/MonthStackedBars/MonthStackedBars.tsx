import {
  CHART_INK,
  chartColor,
  formatMonthTick,
  Table,
  TableFilterSelect,
  TableToolbar,
  TBody,
  Td,
  THead,
  Th,
  useChartFigure,
  useTableFilter,
  useTableSort,
  xTickAnchor,
} from "@repo/ui";
import type { FC } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  usePlotArea,
  useYAxisScale,
  XAxis,
  YAxis,
} from "recharts";
import { monthTicks, yTicks } from "~/components/charts/MonthLinePlot/MonthLinePlot";
import { ChartTooltip } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import {
  chartBarCursorProps,
  chartGridProps,
  chartXAxisProps,
  chartYAxisProps,
} from "~/features/charts/utils/chartProps";
import { formatShare, monthSource } from "../../holdingsModel";
import type { StackedMonthRow, StackedSeries } from "../../holdingsModel";
import { formatMonth } from "../../snapshotModel";
import type { MonthKey } from "../../snapshotModel";
import { barsWrap, endLabel, shareText } from "./MonthStackedBars.styles";

/** A carried month's bar: a lighter fill with a dashed edge, so it never reads as recorded. */
export const CARRIED_BAR = { fillOpacity: 0.3, strokeDasharray: "4 3", strokeWidth: 1.5 } as const;
const RECORDED_FILL_OPACITY = 0.85;

/** The tallest stack, so the axis can start at zero and reach above it (UX C6). */
export const stackMax = (
  rows: ReadonlyArray<StackedMonthRow>,
  series: ReadonlyArray<Pick<StackedSeries, "key">>,
): number =>
  rows.reduce(
    (max, r) =>
      Math.max(
        max,
        series.reduce((sum, s) => sum + Math.max(r.values[s.key] ?? 0, 0), 0),
      ),
    0,
  );

/** Least space in px between two end labels' centres, so 12px text never overlaps. */
const END_LABEL_GAP = 14;

/** Rough width in px of an end label (12px medium text), to keep room for it right of the plot. */
const endLabelWidth = (text: string): number => Math.ceil(text.length * 6.5) + 10;

/**
 * Vertical centres for the end labels, top first: each starts at its segment's middle, then is
 * pushed down to sit at least `gap` below the one above, and the run is pulled back up if it
 * passes `bottom` (never above `top`). Input in any order; output in the input's order.
 */
export function spreadLabels(
  ys: ReadonlyArray<number>,
  gap: number,
  top: number,
  bottom: number,
): Array<number> {
  const order = ys.map((y, i) => ({ y, i })).sort((a, b) => a.y - b.y);
  const placed = order.map((o) => o.y);
  for (let k = 1; k < placed.length; k++) {
    placed[k] = Math.max(placed[k], placed[k - 1] + gap);
  }
  const last = placed.length - 1;
  if (last >= 0 && placed[last] > bottom) {
    placed[last] = bottom;
    for (let k = last - 1; k >= 0; k--) {
      placed[k] = Math.min(placed[k], placed[k + 1] - gap);
    }
  }
  const out = new Array<number>(ys.length);
  order.forEach((o, k) => {
    out[o.i] = Math.max(top, placed[k]);
  });
  return out;
}

interface EndLabelsProps {
  row: StackedMonthRow;
  series: ReadonlyArray<StackedSeries>;
}

/**
 * Names each series beside its segment of the last bar (UX C3, STYLE-GUIDE CH3), in the space kept
 * right of the plot, so up to 3 series need no legend. A series with no segment there is named by
 * the legend instead (`needsLegend`).
 */
const EndLabels: FC<EndLabelsProps> = ({ row, series }) => {
  const plot = usePlotArea();
  const yScale = useYAxisScale();
  if (!plot || !yScale) {
    return null;
  }
  const heights = series.map((s) => Math.max(row.values[s.key] ?? 0, 0));
  const labels = series.flatMap((s, i) => {
    const v = heights[i] ?? 0;
    const below = heights.slice(0, i).reduce((sum, h) => sum + h, 0);
    const mid = yScale(below + v / 2);
    return v > 0 && typeof mid === "number" ? [{ key: s.key, name: s.name, y: mid }] : [];
  });
  const ys = spreadLabels(
    labels.map((l) => l.y),
    END_LABEL_GAP,
    plot.y + END_LABEL_GAP / 2,
    plot.y + plot.height - END_LABEL_GAP / 2,
  );
  return (
    <g data-testid="month-stacked-end-labels">
      {labels.map((l, i) => (
        <text
          className={endLabel()}
          dominantBaseline="central"
          fill={CHART_INK.text}
          key={l.key}
          x={plot.x + plot.width + 6}
          y={ys[i]}
        >
          {l.name}
        </text>
      ))}
    </g>
  );
};

/** "November 2026", with ", carried forward" for a month with no check-in. */
export const tooltipMonthTitle = (row: Pick<StackedMonthRow, "month" | "carried">): string =>
  row.carried ? `${formatMonth(row.month)}, carried forward` : formatMonth(row.month);

interface BarMonthTickProps {
  x?: number;
  y?: number;
  index?: number;
  payload?: { value: string };
  textFor: (label: string) => string;
  count: number;
}

/** An x tick whose last label ends at the plot edge (`xTickAnchor`), as on the net worth chart. */
const BarMonthTick: FC<BarMonthTickProps> = ({ x, y, index = 0, payload, textFor, count }) => (
  <text {...chartXAxisProps.tick} dy="0.71em" textAnchor={xTickAnchor(index, count)} x={x} y={y}>
    {payload ? textFor(payload.value) : ""}
  </text>
);

export interface MonthStackedBarsProps {
  rows: ReadonlyArray<StackedMonthRow>;
  /** Bottom of the stack first. */
  series: ReadonlyArray<StackedSeries>;
  /** Id and test id of the drawing. */
  id: string;
}

/**
 * Monthly stacked bars for the history page's split of what you own and what you owe. The axis
 * starts at zero (UX C6), months use the net worth chart's ticks, and a month with no check-in is
 * drawn lighter with a dashed edge, which the summary and the data table also say in words. Reads
 * the tick limit from the enclosing `ChartFigure`.
 */
export const MonthStackedBars: FC<MonthStackedBarsProps> = ({ rows, series, id }) => {
  const { maxTicks, plotPaddingRight, directLabels } = useChartFigure();
  const lastRow = rows.at(-1);
  const labelled = directLabels && lastRow !== undefined;
  const rightMargin = labelled
    ? Math.max(plotPaddingRight, ...series.map((s) => endLabelWidth(s.name)))
    : plotPaddingRight;
  const ticks = monthTicks(
    rows.map((r) => r.label),
    maxTicks,
  );
  const byLabel = new Map(rows.map((r) => [r.label, r]));
  const oneYear = new Set(rows.map((r) => r.month.slice(0, 4))).size <= 1;
  const yAxisTicks = yTicks([0, stackMax(rows, series)]);
  const data = rows.map((r) => ({ label: r.label, ...r.values }));
  return (
    <div className={barsWrap()} data-testid={id} id={id}>
      <ResponsiveContainer height="100%" width="100%">
        <BarChart data={data} margin={{ top: 12, right: rightMargin, left: 0, bottom: 0 }}>
          <CartesianGrid {...chartGridProps} />
          <XAxis
            dataKey="label"
            {...chartXAxisProps}
            interval={0}
            tick={
              <BarMonthTick
                count={ticks.length}
                textFor={(label) => {
                  const row = byLabel.get(label);
                  return row ? formatMonthTick(row.month, oneYear ? "none" : "2-digit") : "";
                }}
              />
            }
            ticks={ticks}
          />
          <YAxis
            {...chartYAxisProps}
            domain={[0, yAxisTicks.at(-1) ?? 0]}
            interval={0}
            ticks={yAxisTicks}
          />
          <Tooltip
            content={
              <ChartTooltip
                labelFormatter={(label) => {
                  const row = byLabel.get(String(label));
                  return row ? tooltipMonthTitle(row) : String(label);
                }}
                swatches={Object.fromEntries(series.map((s) => [s.key, "area" as const]))}
              />
            }
            cursor={chartBarCursorProps}
          />
          {series.map((s) => (
            <Bar
              dataKey={s.key}
              fill={chartColor(s.color)}
              isAnimationActive={false}
              key={s.key}
              name={s.name}
              stackId="months"
            >
              {rows.map((r) => (
                <Cell
                  fillOpacity={r.carried ? CARRIED_BAR.fillOpacity : RECORDED_FILL_OPACITY}
                  key={r.month}
                  stroke={r.carried ? chartColor(s.color) : "none"}
                  strokeDasharray={r.carried ? CARRIED_BAR.strokeDasharray : undefined}
                  strokeWidth={r.carried ? CARRIED_BAR.strokeWidth : 0}
                />
              ))}
            </Bar>
          ))}
          {labelled ? <EndLabels row={lastRow} series={series} /> : null}
        </BarChart>
      </ResponsiveContainer>
    </div>
  );
};

export interface MonthTableRow {
  month: MonthKey;
  carried: boolean;
  total: number;
  /** Each column's amount, and its share of `total` when the table shows shares. */
  cells: Record<string, { amount: number; share?: number | null }>;
}

export interface MonthStackedTableProps {
  rows: ReadonlyArray<MonthTableRow>;
  columns: ReadonlyArray<{ key: string; label: string }>;
  caption: string;
  totalLabel: string;
  formatCurrency: (value: number) => string;
}

const SOURCE_OPTIONS = [
  { value: "Recorded", label: "Recorded" },
  { value: "Carried forward", label: "Carried forward" },
];

/**
 * The "Show data" table under a stacked chart: every month oldest first until a header sorts it
 * (UX C11), each group's amount (and share, when given), the total, and whether the month was
 * recorded or carried forward, with a filter on that.
 */
export const MonthStackedTable: FC<MonthStackedTableProps> = ({
  rows,
  columns,
  caption,
  totalLabel,
  formatCurrency,
}) => {
  const { filteredRows, filterValues, setFilter } = useTableFilter({
    rows,
    filters: { source: monthSource },
  });
  const sortColumns = {
    month: { value: (r: MonthTableRow) => r.month },
    total: { value: (r: MonthTableRow) => r.total, firstDirection: "desc" as const },
    source: { value: monthSource },
    ...Object.fromEntries(
      columns.map((c) => [
        `col-${c.key}`,
        {
          value: (r: MonthTableRow) => r.cells[c.key]?.amount ?? 0,
          firstDirection: "desc" as const,
        },
      ]),
    ),
  };
  const { sortedRows, getSortProps } = useTableSort<MonthTableRow, string>({
    rows: filteredRows,
    columns: sortColumns,
  });
  return (
    <>
      <TableToolbar>
        <TableFilterSelect
          allLabel="All months"
          label="Source"
          options={SOURCE_OPTIONS}
          value={filterValues.source}
          onChange={(v) => setFilter("source", v)}
        />
      </TableToolbar>
      <Table caption={caption}>
        <THead>
          <tr>
            <Th {...getSortProps("month")}>Month</Th>
            {columns.map((c) => (
              <Th key={c.key} numeric {...getSortProps(`col-${c.key}`)}>
                {c.label}
              </Th>
            ))}
            <Th numeric {...getSortProps("total")}>
              {totalLabel}
            </Th>
            <Th text {...getSortProps("source")}>
              Source
            </Th>
          </tr>
        </THead>
        <TBody>
          {sortedRows.map((r) => (
            <tr key={r.month}>
              <Th scope="row">{formatMonth(r.month)}</Th>
              {columns.map((c) => {
                const cell = r.cells[c.key];
                return (
                  <Td key={c.key} numeric>
                    {formatCurrency(cell?.amount ?? 0)}
                    {cell?.share === undefined ? null : (
                      <span className={shareText()}> ({formatShare(cell.share)})</span>
                    )}
                  </Td>
                );
              })}
              <Td numeric>{formatCurrency(r.total)}</Td>
              <Td text>{monthSource(r)}</Td>
            </tr>
          ))}
        </TBody>
      </Table>
    </>
  );
};

export default MonthStackedBars;
