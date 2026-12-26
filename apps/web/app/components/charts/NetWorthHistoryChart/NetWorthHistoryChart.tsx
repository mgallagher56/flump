import { HISTORY } from "@flump/copy/accounts";
import {
  ChartFigure,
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
import type { FC, ReactNode } from "react";
import { ChartDataRow } from "~/components/charts/ChartDataRow/ChartDataRow";
import type { HistoryChartPoint } from "~/components/charts/historyChartPoint";
import { MonthLinePlot } from "~/components/charts/MonthLinePlot/MonthLinePlot";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { formatMonth } from "~/utils/londonMonth";
import { chartStack } from "./NetWorthHistoryChart.styles";

/** Fewest recorded months worth drawing as a line (plan P10.6). */
export const MIN_CHART_MONTHS = 3;

export interface NetWorthHistoryChartProps {
  points: ReadonlyArray<HistoryChartPoint>;
  /** One sentence with at most 2 figures, shown under the title and read instead of the drawing. */
  summary: string;
  /** Months with a recorded value. Below `MIN_CHART_MONTHS` no line is drawn (P10.6). */
  recordedMonths: number;
  /** The one-line prompt shown instead of the chart when there are too few recorded months. */
  notEnoughDataText?: string;
  /**
   * Quiet links in one row with "Show data" (for example "Add earlier months"), each a
   * `Button variant="link"`, so every link under the chart lines up and looks the same.
   */
  dataActions?: ReactNode;
  /** One line of quiet text under that row ("Next check-in: 1 December 2026"). */
  dataNote?: ReactNode;
  /** Off where the page's own headline is the latest net worth, so it is not said twice (UX H5). */
  endAmount?: boolean;
}

const sourceLabel = (p: Pick<HistoryChartPoint, "recorded">) =>
  p.recorded !== null ? HISTORY.recorded : HISTORY.carriedForward;

const SOURCE_OPTIONS = [HISTORY.recorded, HISTORY.carriedForward].map((label) => ({
  value: label,
  label,
}));

/**
 * The "Show data" table: every month oldest first until a header sorts it, with a filter for
 * recorded or carried-forward months.
 */
const NetWorthMonthTable: FC<{
  points: ReadonlyArray<HistoryChartPoint>;
  formatCurrency: (value: number) => string;
}> = ({ points, formatCurrency }) => {
  const { filteredRows, filterValues, setFilter } = useTableFilter({
    rows: points,
    filters: { source: sourceLabel },
  });
  const { sortedRows, getSortProps } = useTableSort({
    rows: filteredRows,
    columns: {
      month: { value: (p) => p.month },
      netWorth: { value: (p) => p.netWorth, firstDirection: "desc" },
      source: { value: sourceLabel },
    },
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
      <Table caption="Net worth by month">
        <THead>
          <tr>
            <Th {...getSortProps("month")}>Month</Th>
            <Th numeric {...getSortProps("netWorth")}>
              Net worth
            </Th>
            <Th text {...getSortProps("source")}>
              Source
            </Th>
          </tr>
        </THead>
        <TBody>
          {sortedRows.map((p) => (
            <tr key={p.month}>
              <Th scope="row">{formatMonth(p.month)}</Th>
              <Td numeric>{formatCurrency(p.netWorth)}</Td>
              <Td text>{sourceLabel(p)}</Td>
            </tr>
          ))}
        </TBody>
      </Table>
    </>
  );
};

/**
 * Net worth over time from saved monthly snapshots, one solid line. When some months have no check-in,
 * the months with one carry a dot and this month's saved balances an open one, and the caller's summary
 * says so in words. The end point is labelled with net worth (P10.2, P10.3). With fewer than 3 recorded months no line is drawn:
 * the summary and a one-line prompt show instead (P10.6).
 */
export const NetWorthHistoryChart: FC<NetWorthHistoryChartProps> = ({
  points,
  summary,
  recordedMonths,
  notEnoughDataText,
  dataActions,
  dataNote,
  endAmount = true,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const drawn = recordedMonths >= MIN_CHART_MONTHS;
  const last = points.at(-1);

  return (
    <div className={chartStack()}>
      <ChartFigure
        annotation={
          last
            ? { x: last.label, label: endAmount ? formatCurrency(last.netWorth) : "" }
            : undefined
        }
        directLabels
        headingLevel="h2"
        hideTitle
        // One series, named by the title, so no legend. What the dots mean is said in the
        // summary, and the data table's Source column names every carried month.
        minPoints={MIN_CHART_MONTHS}
        notEnoughDataText={notEnoughDataText}
        pointCount={recordedMonths}
        summary={summary}
        title="Net worth over time"
      >
        <MonthLinePlot points={points} />
      </ChartFigure>
      <ChartDataRow
        actions={dataActions}
        note={dataNote}
        table={
          drawn ? <NetWorthMonthTable formatCurrency={formatCurrency} points={points} /> : undefined
        }
        tableName="net worth by month"
      />
    </div>
  );
};
