import { HELD_GROUPS, selectHoldingsChartGroups } from "@flump/finance-engine";
import type { HoldingsOverTime } from "@flump/finance-engine";
import { Layers } from "@flump/icons/web";
import { ChartFigure, FigureWorking, PageSection } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { ChartDataRow } from "~/components/charts/ChartDataRow/ChartDataRow";
import { useBelowMd } from "~/hooks/useBelowMd";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  HELD_GROUP_LABELS,
  HOLDINGS_COPY,
  holdingsRows,
  holdingsSeries,
  holdingsSummary,
  holdingsTotalLabel,
} from "../../holdingsModel";
import type { MonthKey } from "../../snapshotModel";
import { MonthPanels, MonthPanelsTable } from "../MonthPanels/MonthPanels";
import type { MonthTableRow } from "../MonthPanels/MonthPanels";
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
 * Where your money is held over time (E30 v2): what you own each month as one small line chart for
 * each group, the summary with the largest share, the latest total on its own line with its working, and
 * every group's amount and share in the "Show data" table. Saved data only; months with a check-in
 * have a dot when some have none, and the summary says so.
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
          headingLevel="h3"
          hideTitle
          seriesCount={series.length}
          summary={holdingsSummary(holdings, currentMonth)}
          title={HOLDINGS_COPY.chartTitle}
        >
          <MonthPanels id="snapshot-holdings-chart" rows={rows} series={series} />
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
            <MonthPanelsTable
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
