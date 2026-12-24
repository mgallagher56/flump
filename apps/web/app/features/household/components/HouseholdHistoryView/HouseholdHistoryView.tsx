import { carriedSentences } from "@flump/copy/historyOverTime";
import { HOUSEHOLD_ACCOUNT_SHARING } from "@flump/copy/household";
import { ChartLine } from "@flump/icons/web";
import { Button, EmptyState, HeroFigure, InlineAlert, PageSection } from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import {
  MIN_CHART_MONTHS,
  NetWorthHistoryChart,
} from "~/features/snapshot/components/NetWorthHistoryChart/NetWorthHistoryChart";
import { formatMonth } from "~/features/snapshot/snapshotModel";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import type { HouseholdPageViewData } from "../../household";
import { buildHouseholdHistory } from "../../householdHistory";
import { HouseholdConversionNote } from "../HouseholdConversionNote/HouseholdConversionNote";
import { HouseholdCurrencyNotice } from "../HouseholdCurrencyNotice/HouseholdCurrencyNotice";
import { historyNote, historyViewStack } from "./HouseholdHistoryView.styles";

export interface HouseholdHistoryViewProps {
  data: HouseholdPageViewData;
}

/**
 * Household mode on Net worth history (E34 C4). Reads only `GET /household/view` and charts its
 * monthly household net worth over shared accounts. Never hints at unshared items (G3).
 */
export const HouseholdHistoryView: FC<HouseholdHistoryViewProps> = ({ data }) => {
  const { formatCurrency } = useFormatCurrency();

  const series = useMemo(
    () => (data.view ? buildHouseholdHistory(data.view.netWorthHistory) : null),
    [data.view],
  );

  if (data.ratesUnavailable) {
    return (
      <div className={historyViewStack()} data-testid="household-history-view">
        <HouseholdCurrencyNotice reason="noRates" />
      </div>
    );
  }

  if (data.view === null || series === null) {
    return (
      <div className={historyViewStack()} data-testid="household-history-view">
        <InlineAlert tone="danger">
          We could not load the household history. Reload the page to try again.
        </InlineAlert>
      </div>
    );
  }

  if (data.view.accounts.length === 0) {
    return (
      <div className={historyViewStack()} data-testid="household-history-view">
        <EmptyState
          action={
            <Button asChild variant="outline">
              <Link to="/app/settings?tab=household">Manage what you share</Link>
            </Button>
          }
          description="Each person chooses which accounts to share in Settings."
          title="No shared accounts yet"
        />
      </div>
    );
  }

  const latest = series.points.at(-1);
  const first = series.points[0];

  if (!latest || !first) {
    return (
      <div className={historyViewStack()} data-testid="household-history-view">
        <EmptyState
          description="Monthly balances for shared accounts will appear here once recorded."
          title="No monthly balances yet"
        />
      </div>
    );
  }
  const hasJoint = data.view.accounts.some((a) => a.ownership === "joint");
  const latestFormatted = formatCurrency(latest.netWorth);
  const lead =
    series.points.length >= 2
      ? `Household net worth moved from ${formatCurrency(first.netWorth)} in ${formatMonth(first.month)} to ${latestFormatted} in ${formatMonth(latest.month)}.`
      : `Household net worth recorded for ${formatMonth(latest.month)}: ${latestFormatted}.`;
  // The view does not say which month is this one, so an open dot is worded as any month's. With too
  // few months there is no chart, so no dots to explain.
  const dots =
    series.recordedMonths >= MIN_CHART_MONTHS
      ? carriedSentences(
          series.points.map((p) => ({ month: p.month, carried: p.recorded === null })),
          "",
        )
      : [];
  const summary = [lead, ...dots].join(" ");

  return (
    <div className={historyViewStack()} data-testid="household-history-view">
      <HeroFigure
        label="Household net worth"
        subline={`Recorded for ${formatMonth(latest.month)}.`}
        value={latest.netWorth}
      />

      <PageSection
        description="Monthly totals from recorded balances of shared accounts."
        icon={ChartLine}
        id="household-history-chart"
        title="Household net worth over time"
        tone="neutral"
      >
        <NetWorthHistoryChart
          endAmount={false}
          notEnoughDataText={
            series.recordedMonths < MIN_CHART_MONTHS
              ? `There ${series.recordedMonths === 1 ? "is 1 month" : `are ${series.recordedMonths} months`} of shared history. The chart appears once 3 months are recorded.`
              : undefined
          }
          points={series.points}
          recordedMonths={series.recordedMonths}
          summary={summary}
        />
      </PageSection>

      <HouseholdConversionNote conversion={data.view.conversion} history />

      {hasJoint ? (
        <p className={historyNote()}>{HOUSEHOLD_ACCOUNT_SHARING.sameAccountTwice}</p>
      ) : null}
    </div>
  );
};
