import { chartKeyLabel } from "@flump/copy/historyOverTime";
import { HELD_GROUPS, selectHoldingsChartGroups } from "@flump/finance-engine";
import type { HoldingsOverTime } from "@flump/finance-engine";
import { Layers } from "@flump/icons/web";
import { ChartFigure, ChartLegend, FigureWorking, PageSection } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { ChartDataRow } from "~/components/charts/ChartDataRow/ChartDataRow";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  HELD_GROUP_LABELS,
  HOLDINGS_COPY,
  holdingsRows,
  holdingsSeries,
  holdingsSummary,
  holdingsTotalLabel,
  needsLegend,
} from "../../holdingsModel";
import type { MonthKey } from "../../snapshotModel";
import { useBelowMd } from "../../useBelowMd";
import { MonthStackedBars, MonthStackedTable } from "../MonthStackedBars/MonthStackedBars";
import type { MonthTableRow } from "../MonthStackedBars/MonthStackedBars";
import { sectionStack, totalFigure, totalLine } from "./HoldingsOverTimeSection.styles";

/** At most 4 series on a wide screen and 3 on a phone (UX C3). */
export const HOLDINGS_MAX_SERIES = { wide: 4, phone: 3 } as const;

export interface HoldingsOverTimeSectionProps {
  /** From `selectHoldingsOverTime` over the page's net worth series. */
  holdings: HoldingsOverTime;
  /** The current Europe/London month. */
  currentMonth: MonthKey;
}

/**
 * Where your money is held over time (E30 v2): what you own each month as stacked bars by group,
 * the summary with the largest share, the latest total on its own line with its working, and
 * every group's amount and share in the "Show data" table. Saved data only; carried months are drawn
 * dashed and named in words.
 */
export const HoldingsOverTimeSection: FC<HoldingsOverTimeSectionProps> = ({
  holdings,
  currentMonth,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const phone = useBelowMd();
  const groups = useMemo(
    () =>
      selectHoldingsChartGroups(
        holdings,
        phone ? HOLDINGS_MAX_SERIES.phone : HOLDINGS_MAX_SERIES.wide,
      ),
    [holdings, phone],
  );
  const series = holdingsSeries(groups);
  const rows = holdingsRows(holdings, groups);
  const whole = (v: number) => formatCurrency(v, { maximumFractionDigits: 0 });
  const tableRows: Array<MonthTableRow> = holdings.months.map((m) => ({
    month: m.month,
    carried: m.carried,
    total: m.total,
    cells: Object.fromEntries(
      HELD_GROUPS.map((g) => [g, { amount: m.amounts[g], share: m.shares[g] }]),
    ),
  }));
  return (
    <PageSection
      description={HOLDINGS_COPY.description}
      icon={Layers}
      id="snapshot-holdings"
      title={HOLDINGS_COPY.title}
      tone="neutral"
    >
      <div className={sectionStack()}>
        <ChartFigure
          // Each segment of the last bar is named beside it (C3, CH3); a legend joins them only
          // with 4 series or a series with no segment there.
          directLabels
          headingLevel="h3"
          hideTitle
          legend={
            needsLegend(series, rows) ? (
              <ChartLegend
                id="snapshot-holdings-legend"
                items={series.map((s) => ({
                  id: s.key,
                  label: s.name,
                  color: s.color,
                  swatch: "area" as const,
                }))}
                label={chartKeyLabel(HOLDINGS_COPY.total)}
              />
            ) : undefined
          }
          seriesCount={series.length}
          summary={holdingsSummary(holdings, currentMonth)}
          title={HOLDINGS_COPY.chartTitle}
        >
          <MonthStackedBars id="snapshot-holdings-chart" rows={rows} series={series} />
        </ChartFigure>
        {/* The latest total, named by id so its working pairs with it (G15). Its own line, clear
            of the "Show data" row. */}
        {holdings.working && holdings.latest ? (
          <div className={totalLine()}>
            <span>{holdingsTotalLabel(holdings.latest.month)}</span>
            <span className={totalFigure()}>
              <span data-figure id="holdings-total">
                {whole(holdings.latest.total)}
              </span>
              <FigureWorking id="holdings-total-working" working={holdings.working} />
            </span>
          </div>
        ) : null}
        <ChartDataRow
          tableName={HOLDINGS_COPY.dataName}
          table={
            <MonthStackedTable
              caption={HOLDINGS_COPY.tableCaption}
              columns={holdings.groups.map((g) => ({ key: g, label: HELD_GROUP_LABELS[g] }))}
              formatCurrency={formatCurrency}
              rows={tableRows}
              totalLabel={HOLDINGS_COPY.total}
            />
          }
        />
      </div>
    </PageSection>
  );
};

export default HoldingsOverTimeSection;
