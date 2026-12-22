import {
  acrossDebts,
  addRatePrompt,
  payingCaption,
  PROMO_REVERT_ASSUMED_LINE,
  SUMMARY,
} from "@flump/copy/debt";
import type { DebtPageFigures } from "@flump/finance-engine";
import { Button, HeroFigure, KpiCard, KpiStrip } from "@repo/ui";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { assumptionLine, stripGroup, summaryStack } from "./DebtSummary.styles";

export interface DebtSummaryProps {
  /** Saved total owed, always a positive amount (liabilities are stored negative). */
  totalDebt: number;
  /** How many debts make up the total. */
  debtCount: number;
  /** Sum of the saved minimum payments. */
  monthlyMinimumTotal: number;
  /** Debt-free date when paying the minimum payments only (an estimate). */
  debtFreeDate: string;
  /** How many debts have no stored APR. Any missing APR means the estimates cannot be worked out. */
  missingAprCount?: number;
  /** True when any minimum payment is an estimate rather than a stored figure. */
  minimumEstimated?: boolean;
  /** False when the minimum payments never pay off the debts. */
  payoffAchievable?: boolean;
  /** Opens the edit form for a debt without a rate (the one prompt's one button). */
  onAddRate?: () => void;
  /** True when a 0% deal ends inside the schedule with no rate saved for after it. */
  promoRevertAssumed?: boolean;
  /** Engine-built workings for total debt, debt-free date and monthly minimum total (W5 / G15). */
  workings?: DebtPageFigures["workings"];
}

/**
 * Debt page first view (E16 PR 6, ruling D2): the saved total in `HeroFigure`, then a strip of 2.
 * The debt-free date is an estimate, so it is the first KPI with an "Estimate" caption, never the
 * hero. Saved figures only: nothing here reads the scenario zone. With an APR missing, the date
 * cannot be worked out and one prompt with one button replaces the strip (P3.2).
 */
export const DebtSummary: FC<DebtSummaryProps> = ({
  totalDebt,
  debtCount,
  monthlyMinimumTotal,
  debtFreeDate,
  missingAprCount = 0,
  minimumEstimated = false,
  payoffAchievable = true,
  onAddRate,
  promoRevertAssumed = false,
  workings,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const aprUnknown = missingAprCount > 0;

  return (
    <div className={summaryStack}>
      <HeroFigure
        id="debt-total"
        label={SUMMARY.total}
        subline={acrossDebts(debtCount)}
        saved
        figureKey="debt.total"
        value={formatCurrency(Math.abs(totalDebt))}
        working={workings?.totalDebt ?? undefined}
      />
      <div className={stripGroup}>
        <KpiStrip
          emptyPrompt={{
            title: addRatePrompt(missingAprCount, debtCount),
            action: onAddRate ? (
              <Button size="sm" type="button" variant="outline" onClick={onAddRate}>
                {SUMMARY.addRate}
              </Button>
            ) : undefined,
          }}
          items={[
            <KpiCard
              explain={workings && !aprUnknown ? undefined : SUMMARY.estimateExplain}
              id="debt-free-date"
              key="date"
              label={SUMMARY.debtFree}
              subtext={SUMMARY.estimate}
              unset={aprUnknown}
              value={aprUnknown ? null : payoffAchievable ? debtFreeDate : SUMMARY.notPaidOff}
              working={!aprUnknown ? workings?.debtFreeDate : undefined}
            />,
            <KpiCard
              // With no working, the card says how the total is made, in the words the phone
              // Debt screen uses too. A working replaces it.
              explain={
                workings?.monthlyMinimumTotal
                  ? undefined
                  : minimumEstimated
                    ? SUMMARY.payingExplainEstimated
                    : SUMMARY.payingExplain
              }
              id="debt-paying-monthly"
              key="monthly"
              label={SUMMARY.paying}
              subtext={payingCaption(minimumEstimated)}
              value={monthlyMinimumTotal}
              working={workings?.monthlyMinimumTotal}
            />,
          ]}
        />
        {promoRevertAssumed && !aprUnknown ? (
          <p className={assumptionLine}>{PROMO_REVERT_ASSUMED_LINE}</p>
        ) : null}
      </div>
    </div>
  );
};
