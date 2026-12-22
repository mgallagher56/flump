import { chartKeyLabel } from "@flump/copy/historyOverTime";
import type { DebtsOverTime } from "@flump/finance-engine";
import { CreditCard } from "@flump/icons/web";
import { ChartFigure, ChartLegend, FigureWorking, PageSection } from "@repo/ui";
import type { FC } from "react";
import { ChartDataRow } from "~/components/charts/ChartDataRow/ChartDataRow";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  DEBTS_COPY,
  debtsRows,
  debtsSeries,
  debtsSummary,
  debtsTotalLabel,
  needsLegend,
  OWED_GROUP_LABELS,
} from "../../holdingsModel";
import type { MonthKey } from "../../snapshotModel";
import { MonthStackedBars, MonthStackedTable } from "../MonthStackedBars/MonthStackedBars";
import type { MonthTableRow } from "../MonthStackedBars/MonthStackedBars";
import { sectionStack, totalFigure, totalLine } from "./DebtsOverTimeSection.styles";

export interface DebtsOverTimeSectionProps {
  /** From `selectDebtsOverTime` over the page's net worth series. */
  debts: DebtsOverTime;
  /** The current Europe/London month. */
  currentMonth: MonthKey;
}

/**
 * Debts over time (E30 v2): what you owe each month as stacked bars of debts, mortgages and (when
 * net worth counts them) student loans, with one summary of the change since the first month
 * worded the same whichever way it moved (advice policy R1), and the latest total on its own line
 * with its working. Saved
 * data only; carried months are drawn dashed and named in words.
 */
export const DebtsOverTimeSection: FC<DebtsOverTimeSectionProps> = ({ debts, currentMonth }) => {
  const { formatCurrency } = useFormatCurrency();
  const series = debtsSeries(debts);
  const rows = debtsRows(debts);
  const whole = (v: number) => formatCurrency(v, { maximumFractionDigits: 0 });
  const tableRows: Array<MonthTableRow> = debts.months.map((m) => ({
    month: m.month,
    carried: m.carried,
    total: m.total,
    cells: Object.fromEntries(debts.groups.map((g) => [g, { amount: m.amounts[g] }])),
  }));
  return (
    <PageSection
      description={DEBTS_COPY.description}
      icon={CreditCard}
      id="snapshot-debts"
      title={DEBTS_COPY.title}
      tone="neutral"
    >
      <div className={sectionStack()}>
        <ChartFigure
          // Each segment of the last bar is named beside it (C3, CH3); a legend joins them only
          // when a series has no segment there (at most 3 series here).
          directLabels
          headingLevel="h3"
          hideTitle
          legend={
            needsLegend(series, rows) ? (
              <ChartLegend
                id="snapshot-debts-legend"
                items={series.map((s) => ({
                  id: s.key,
                  label: s.name,
                  color: s.color,
                  swatch: "area" as const,
                }))}
                label={chartKeyLabel(DEBTS_COPY.total)}
              />
            ) : undefined
          }
          seriesCount={series.length}
          summary={debtsSummary(debts, currentMonth)}
          title={DEBTS_COPY.chartTitle}
        >
          <MonthStackedBars id="snapshot-debts-chart" rows={rows} series={series} />
        </ChartFigure>
        {/* The latest total, named by id so its working pairs with it (G15). Its own line, clear
            of the "Show data" row. */}
        {debts.working && debts.last ? (
          <div className={totalLine()}>
            <span>{debtsTotalLabel(debts.last.month)}</span>
            <span className={totalFigure()}>
              <span data-figure id="debts-total">
                {whole(debts.last.total)}
              </span>
              <FigureWorking id="debts-total-working" working={debts.working} />
            </span>
          </div>
        ) : null}
        <ChartDataRow
          tableName={DEBTS_COPY.dataName}
          table={
            <MonthStackedTable
              caption={DEBTS_COPY.tableCaption}
              columns={debts.groups.map((g) => ({ key: g, label: OWED_GROUP_LABELS[g] }))}
              formatCurrency={formatCurrency}
              rows={tableRows}
              totalLabel={DEBTS_COPY.total}
            />
          }
        />
      </div>
    </PageSection>
  );
};

export default DebtsOverTimeSection;
