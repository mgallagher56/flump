import { COST, interestLegend, interestShare, loanLegend } from "@flump/copy/mortgage";
import { calculateMortgageCostSummary } from "@flump/finance-engine";
import { ProgressBar } from "@repo/ui";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  breakdown,
  costLabel,
  costList,
  costRow,
  costValue,
  interestShareText,
  legendDot,
  legendItem,
  legendRow,
  resultsBody,
  summaryText,
} from "./MortgageTracker.styles";

/**
 * Cost details for the saved figures (E16 PR 6), the page's "What your mortgage costs" section. The
 * monthly payment is the page's hero, so it is not repeated here. Saved figures only: nothing is
 * editable, so nothing can drift from what is stored.
 */
export interface MortgageTrackerProps {
  loanAmount: number;
  interestRate: number;
  remainingTerm: number;
  mortgageType?: "repayment" | "interest-only";
}

export const MortgageTracker: FC<MortgageTrackerProps> = ({
  loanAmount,
  interestRate,
  remainingTerm,
  mortgageType = "repayment",
}) => {
  const { formatCurrency } = useFormatCurrency();
  const isInterestOnly = mortgageType === "interest-only";

  const costSummary = calculateMortgageCostSummary(
    loanAmount,
    interestRate,
    remainingTerm,
    mortgageType,
  );

  // The page only has this section when every figure is known; say so plainly otherwise.
  if (costSummary === null) {
    return (
      <p className={summaryText} id="tracker-empty">
        {COST.empty}
      </p>
    );
  }

  const { totalInterest, totalPaid, interestPercentage } = costSummary;

  return (
    <div className={resultsBody()} data-testid="mortgage-cost-details">
      <dl className={costList()}>
        <div className={costRow()}>
          <dt className={costLabel()}>{COST.totalInterest}</dt>
          <dd className={costValue()}>{formatCurrency(totalInterest)}</dd>
        </div>
        <div className={costRow()}>
          <dt className={costLabel()}>{COST.totalPaid}</dt>
          <dd className={costValue()}>{formatCurrency(totalPaid)}</dd>
        </div>
        {isInterestOnly ? (
          <div className={costRow()}>
            <dt className={costLabel()}>{COST.loanAtEnd}</dt>
            <dd className={costValue()}>{formatCurrency(loanAmount)}</dd>
          </div>
        ) : null}
      </dl>

      <div className={breakdown()}>
        <ProgressBar
          height={12}
          label="Cost split"
          value={interestPercentage}
          valueDisplay={
            <span className={interestShareText}>{interestShare(interestPercentage)}</span>
          }
          variant="neutral"
        />
        <div className={legendRow()}>
          <span className={legendItem()}>
            <span aria-hidden="true" className={legendDot({ kind: "principal" })} />
            <span>{loanLegend(isInterestOnly, loanAmount)}</span>
          </span>
          <span className={legendItem()}>
            <span aria-hidden="true" className={legendDot({ kind: "interest" })} />
            <span>{interestLegend(totalInterest)}</span>
          </span>
        </div>
      </div>
    </div>
  );
};
