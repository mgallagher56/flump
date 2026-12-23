import { panelStart } from "@flump/copy/historyOverTime";
import { pounds } from "@flump/copy/pension";
import { selectPanelRange } from "@flump/finance-engine";
import {
  chartColor,
  formatMonthTick,
  Table,
  TableFilterSelect,
  TableToolbar,
  TBody,
  Td,
  THead,
  Th,
  useTableFilter,
  useTableSort,
} from "@repo/ui";
import type { FC } from "react";
import {
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import {
  endDotProps,
  monthDots,
  plotMonthTitle,
} from "~/components/charts/MonthLinePlot/MonthLinePlot";
import { ChartTooltip } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import {
  chartCursorProps,
  chartLineProps,
  chartXAxisProps,
} from "~/features/charts/utils/chartProps";
import { formatShare, monthSource } from "../../holdingsModel";
import type { PanelMonthRow, PanelSeries } from "../../holdingsModel";
import { formatMonth } from "../../snapshotModel";
import type { MonthKey } from "../../snapshotModel";
import {
  panel,
  panelEnd,
  panelGrid,
  panelHead,
  panelName,
  panelPlot,
  panelStartText,
  shareText,
} from "./MonthPanels.styles";

/** Room inside the plot for half a dot, so none is cut at an edge. */
const PLOT_MARGIN = { top: 8, right: 8, left: 8, bottom: 0 } as const;

interface PanelTickProps {
  x?: number;
  y?: number;
  index?: number;
  payload?: { value: string };
  textFor: (label: string) => string;
}

/** The first month starts at the left edge and the last ends at the right, so neither is cut. */
const PanelTick: FC<PanelTickProps> = ({ x, y, index = 0, payload, textFor }) => (
  <text
    {...chartXAxisProps.tick}
    dy="0.71em"
    textAnchor={index === 0 ? "start" : "end"}
    x={x}
    y={y}
  >
    {payload ? textFor(payload.value) : ""}
  </text>
);

const MonthPanel: FC<{ rows: ReadonlyArray<PanelMonthRow>; series: PanelSeries }> = ({
  rows,
  series,
}) => {
  const points = rows.map((r) => {
    const value = r.values[series.key] ?? 0;
    return { month: r.month, label: r.label, value, recorded: r.carried ? null : value };
  });
  const first = points[0];
  const last = points.at(-1);
  if (!first || !last) {
    return null;
  }
  const { low, high } = selectPanelRange(points.map((p) => p.value));
  const oneYear = first.month.slice(0, 4) === last.month.slice(0, 4);
  const byLabel = new Map(points.map((p) => [p.label, p.month]));
  return (
    <div className={panel()} data-panel={series.key}>
      <div className={panelHead()}>
        <div className={panelName()}>
          <svg aria-hidden="true" height="10" width="10">
            <rect fill={chartColor(series.color)} height="10" rx="2" width="10" />
          </svg>
          {series.name}
        </div>
        <div className={panelEnd()}>{pounds(last.value)}</div>
        <div className={panelStartText()}>{panelStart(first.value)}</div>
      </div>
      <div className={panelPlot()}>
        <ResponsiveContainer height="100%" width="100%">
          <LineChart data={points} margin={PLOT_MARGIN}>
            <XAxis
              dataKey="label"
              {...chartXAxisProps}
              interval={0}
              tick={
                <PanelTick
                  textFor={(label) =>
                    formatMonthTick(byLabel.get(label) ?? label, oneYear ? "none" : "2-digit")
                  }
                />
              }
              ticks={first === last ? [first.label] : [first.label, last.label]}
            />
            <YAxis domain={[low, high]} hide />
            <Tooltip
              content={
                <ChartTooltip labelFormatter={(label) => plotMonthTitle(points, String(label))} />
              }
              cursor={chartCursorProps}
            />
            <Line
              {...chartLineProps(series.color)}
              dataKey="value"
              dot={monthDots(points, series.color, 4)}
              name={series.name}
              strokeWidth={2}
              type="linear"
            />
            <ReferenceDot
              {...endDotProps(last.recorded !== null, series.color)}
              r={5}
              x={last.label}
              y={last.value}
            />
          </LineChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
};

export interface MonthPanelsProps {
  rows: ReadonlyArray<PanelMonthRow>;
  /** One panel each, in this order. */
  series: ReadonlyArray<PanelSeries>;
  /** Id and test id of the drawing. */
  id: string;
}

/**
 * What you own or owe by month, one small line chart for each group (UX C2). Groups differ in size by
 * a hundred times, so stacked on one scale the small ones could not be read; here each has its own
 * scale (`selectPanelRange`) and says its latest and first amounts in words, with its name beside its
 * colour. In a row on a wide screen, one under the other on a phone.
 */
export const MonthPanels: FC<MonthPanelsProps> = ({ rows, series, id }) => (
  <div className={panelGrid()} data-testid={id} id={id}>
    {series.map((s) => (
      <MonthPanel key={s.key} rows={rows} series={s} />
    ))}
  </div>
);

export interface MonthTableRow {
  month: MonthKey;
  carried: boolean;
  total: number;
  /** Each column's amount, and its share of `total` when the table shows shares. */
  cells: Record<string, { amount: number; share?: number | null }>;
}

export interface MonthPanelsTableProps {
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
 * The "Show data" table under the panels: every month oldest first until a header sorts it
 * (UX C11), each group's amount (and share, when given), the total, and whether the month was
 * recorded or carried forward, with a filter on that.
 */
export const MonthPanelsTable: FC<MonthPanelsTableProps> = ({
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
