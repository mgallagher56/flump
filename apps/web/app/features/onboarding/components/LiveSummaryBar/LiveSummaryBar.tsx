import { LIVE_SUMMARY } from "@flump/copy/onboarding";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { REGION_ASSUMPTION_LABEL } from "~/utils/taxTrapCopy";
import type { OnboardingSummary } from "../../deriveOnboardingSummary";
import { liveSummaryRecipe } from "./LiveSummaryBar.styles";

export interface LiveSummaryBarProps {
  summary: OnboardingSummary;
  /** True when a gross salary is being used and no tax region has been chosen yet. */
  assumingRegion: boolean;
}

export const LiveSummaryBar: FC<LiveSummaryBarProps> = ({ summary, assumingRegion }) => {
  const { formatCurrency } = useFormatCurrency();
  const classes = liveSummaryRecipe({ tone: summary.hasIncome ? "neutral" : "unset" });
  return (
    <div
      className={classes.cell}
      data-testid="onboarding-live-summary"
      id="onboarding-live-summary"
    >
      <span className={classes.label} id="onboarding-take-home-label">
        {summary.takeHomeTyped ? LIVE_SUMMARY.typedLabel : LIVE_SUMMARY.estimateLabel}
      </span>
      {summary.hasIncome && summary.takeHomeRefusal ? (
        // Refused (the year's rates are not published): one quiet line in place of the figure.
        <span
          className={classes.note}
          data-testid="onboarding-take-home-refusal"
          id="onboarding-take-home-refusal"
        >
          {summary.takeHomeRefusal}
        </span>
      ) : (
        <span
          className={classes.figure}
          data-figure="takeHome.monthly"
          data-testid="onboarding-take-home"
          id="onboarding-take-home"
        >
          {summary.hasIncome ? formatCurrency(summary.monthlyTakeHome) : LIVE_SUMMARY.notSet}
        </span>
      )}
      {assumingRegion && summary.hasIncome && !summary.takeHomeRefusal ? (
        <span
          className={classes.note}
          data-testid="onboarding-take-home-assumption"
          id="onboarding-take-home-assumption"
        >
          {REGION_ASSUMPTION_LABEL}
        </span>
      ) : null}
      {summary.hasIncome && summary.takeHomeNote && !summary.takeHomeRefusal ? (
        <span
          className={classes.note}
          data-testid="onboarding-take-home-note"
          id="onboarding-take-home-note"
        >
          {summary.takeHomeNote}
        </span>
      ) : null}
    </div>
  );
};
