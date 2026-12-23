import {
  ACCOUNT,
  accountChartSummary as summaryWords,
  accountChartTitle,
  accountMonthNote,
} from "@flump/copy/accounts";
import { selectSeriesChange } from "@flump/finance-engine";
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
import { useMemo } from "react";
import type { FC } from "react";
import { ChartDataRow } from "~/components/charts/ChartDataRow/ChartDataRow";
import { MonthLinePlot } from "~/components/charts/MonthLinePlot/MonthLinePlot";
import { formatMonth, toLinePoints } from "~/features/snapshot/snapshotModel";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { chartStack } from "./AccountDetailChart.styles";

/** One month of an account's balance, oldest first. */
export interface AccountChartRow {
  month: number;
  year: number;
  /** The balance as shown (a debt is the amount owed). */
  value: number;
  /** How a recorded figure was given: "calculated", "confirmed", or typed (anything else). */
  source?: unknown;
  /** This month's saved balance, not recorded yet: the open dot at the end. */
  carried?: boolean;
  /** No balance recorded: the last one before it, drawn with no dot. */
  filled?: boolean;
}

interface AccountDetailChartProps {
  accountDetails: ReadonlyArray<AccountChartRow>;
  /** Accessible name for the chart (for example "Mortgage balance history"). */
  title?: string;
}

/** Said in place of the chart below two months. */
const ACCOUNT_CHART_NOT_ENOUGH = ACCOUNT.chartNotEnough;

/** Fewest months worth a line on the account page. */
const MIN_ACCOUNT_POINTS = 2;

const monthKey = (r: AccountChartRow): string => `${r.year}-${String(r.month).padStart(2, "0")}`;

/** How the figure was given, for the "Show data" table's Source column. */
export const accountSourceLabel = (row: AccountChartRow): string =>
  accountMonthNote({
    source: typeof row.source === "string" ? row.source : null,
    carried: row.carried === true ? true : undefined,
    filled: row.filled === true ? true : undefined,
  });

/**
 * The summary under the account chart: the change since the first month, what the dots mean when a
 * month was missed and, when this month is not recorded, one clause for the open dot. Matches the
 * net worth history summary.
 */
export const accountChartSummary = (rows: ReadonlyArray<AccountChartRow>): string =>
  summaryWords(
    rows[0] ? monthKey(rows[0]) : null,
    selectSeriesChange(rows),
    rows.at(-1)?.carried === true,
    rows.some((r) => r.filled === true),
  );

const SOURCE_FILTER_OPTIONS = [
  ACCOUNT.recorded,
  ACCOUNT.confirmed,
  ACCOUNT.calculated,
  ACCOUNT.carriedForward,
  ACCOUNT.savedBalance,
].map((label) => ({ value: label, label }));

/**
 * The "Show data" table: every month in order, oldest first, until a header sorts it. The source
 * filter narrows it to the months given one way (`SOURCE_FILTER_OPTIONS`).
 */
const AccountMonthTable: FC<{
  rows: ReadonlyArray<AccountChartRow>;
  title: string;
  formatCurrency: (value: number) => string;
}> = ({ rows, title, formatCurrency }) => {
  const { filteredRows, filterValues, setFilter } = useTableFilter({
    rows,
    filters: { source: accountSourceLabel },
  });
  const { sortedRows, getSortProps } = useTableSort({
    rows: filteredRows,
    columns: {
      month: { value: monthKey },
      balance: { value: (r) => r.value, firstDirection: "desc" },
      source: { value: accountSourceLabel },
    },
  });
  const present = new Set(rows.map(accountSourceLabel));
  return (
    <>
      <TableToolbar>
        <TableFilterSelect
          allLabel="All sources"
          label="Source"
          options={SOURCE_FILTER_OPTIONS.filter((o) => present.has(o.value))}
          value={filterValues.source}
          onChange={(v) => setFilter("source", v)}
        />
      </TableToolbar>
      <Table caption={`${title} by month`}>
        <THead>
          <tr>
            <Th {...getSortProps("month")}>Month</Th>
            <Th numeric {...getSortProps("balance")}>
              Balance
            </Th>
            <Th text {...getSortProps("source")}>
              Source
            </Th>
          </tr>
        </THead>
        <TBody>
          {sortedRows.map((r) => (
            <tr key={monthKey(r)}>
              <Th scope="row">{formatMonth(monthKey(r))}</Th>
              <Td numeric>{formatCurrency(r.value)}</Td>
              <Td text>{accountSourceLabel(r)}</Td>
            </tr>
          ))}
        </TBody>
      </Table>
    </>
  );
};

/**
 * One account's balance over time, drawn exactly like net worth history (the shared
 * `MonthLinePlot`): evenly spaced month ticks, round £k ticks, the end point labelled with the
 * current figure, and an open last dot when this month is not recorded. The visible summary
 * carries the takeaway; "Show data" lists every month with how it was given.
 */
const AccountDetailChart: FC<AccountDetailChartProps> = ({
  accountDetails,
  title = accountChartTitle(""),
}) => {
  const { formatCurrency } = useFormatCurrency();
  const points = useMemo(
    () =>
      toLinePoints(
        accountDetails.map((r) => ({
          month: monthKey(r),
          value: r.value,
          carried: r.carried === true || r.filled === true,
        })),
      ),
    [accountDetails],
  );
  const last = points.at(-1);

  return (
    <div className={chartStack()}>
      <ChartFigure
        annotation={last ? { x: last.label, label: formatCurrency(last.netWorth) } : undefined}
        directLabels
        headingLevel="h2"
        hideTitle
        minPoints={MIN_ACCOUNT_POINTS}
        notEnoughDataText={ACCOUNT_CHART_NOT_ENOUGH}
        pointCount={points.length}
        summary={accountChartSummary(accountDetails)}
        title={title}
      >
        <MonthLinePlot id="account-detail-chart" points={points} valueName="Balance" />
      </ChartFigure>
      <ChartDataRow
        table={
          accountDetails.length > 0 ? (
            <AccountMonthTable
              formatCurrency={formatCurrency}
              rows={accountDetails}
              title={title}
            />
          ) : undefined
        }
      />
    </div>
  );
};

export default AccountDetailChart;
