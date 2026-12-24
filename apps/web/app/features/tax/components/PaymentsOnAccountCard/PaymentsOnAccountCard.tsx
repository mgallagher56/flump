import {
  dueOn,
  noPaymentsMadeLine,
  PAYMENT_DATES,
  paymentPlanLabel,
  paymentPlanReason,
} from "@flump/copy/selfAssessment";
import { selfAssessmentPaymentPlans } from "@flump/finance-engine";
import type { SelfAssessmentPaymentPlanKind } from "@flump/finance-engine";
import { Card, Money, SegmentedControl } from "@repo/ui";
import { useState } from "react";
import type { FC } from "react";
import {
  body,
  caption,
  deadline,
  deadlineName,
  deadlines,
  intro,
  title,
} from "./PaymentsOnAccountCard.styles";

export interface PaymentsOnAccountCardProps {
  /** Estimated bill for the year, in pounds. */
  annualSelfAssessmentTax: number;
  /** The tax year the bill is for, e.g. "2026/27". */
  taxYear: string;
  /** Tax for the year already taken at source, such as through PAYE. */
  taxDeductedAtSource?: number;
}

/**
 * When the estimated bill is paid. A choice between payments on account and paying all at once,
 * starting on the one the engine expects and marked "expected"; the choice only changes what this
 * card shows and is never saved. The dates, the £1,000 and 80% thresholds and the amounts come
 * from the engine (`selfAssessmentPaymentPlans`); this card only lays them out. Neutral styling
 * throughout: a deadline is a fact.
 */
export const PaymentsOnAccountCard: FC<PaymentsOnAccountCardProps> = ({
  annualSelfAssessmentTax,
  taxYear,
  taxDeductedAtSource,
}) => {
  // The engine rounds the bill to the pound and gives both plans; none when there is no bill.
  const plans = selfAssessmentPaymentPlans(annualSelfAssessmentTax, taxYear, taxDeductedAtSource);
  // A view choice only: null follows the engine's expected plan, so a new estimate moves with it.
  const [chosen, setChosen] = useState<SelfAssessmentPaymentPlanKind | null>(null);
  if (!plans) {
    return null;
  }
  const plan = chosen ?? plans.expected;
  const january = dueOn(plans.allAtOnce.january.date);

  return (
    <Card grain="standard" as="section" data-testid="payments-on-account-card" padding="lg">
      <div className={body()}>
        <h3 className={title()}>{PAYMENT_DATES.title}</h3>
        <SegmentedControl<SelfAssessmentPaymentPlanKind>
          data-testid="payment-plan-choice"
          hideLegend
          legend={PAYMENT_DATES.choice}
          options={[
            {
              value: "paymentsOnAccount",
              label: paymentPlanLabel("paymentsOnAccount", plans.expected),
            },
            { value: "allAtOnce", label: paymentPlanLabel("allAtOnce", plans.expected) },
          ]}
          value={plan}
          onValueChange={setChosen}
        />
        <p className={intro()}>{paymentPlanReason(plan, plans)}</p>
        {plan === "paymentsOnAccount" ? (
          <div className={deadlines()}>
            <div className={deadline()}>
              <h4 className={deadlineName()}>{january}</h4>
              <Money fractionDigits={0} size="md" value={plans.paymentsOnAccount.january.amount} />
              <span className={caption()}>{PAYMENT_DATES.januaryWithPayment}</span>
            </div>
            <div className={deadline()}>
              <h4 className={deadlineName()}>{dueOn(plans.paymentsOnAccount.july.date)}</h4>
              <Money fractionDigits={0} size="md" value={plans.paymentsOnAccount.july.amount} />
              <span className={caption()}>{PAYMENT_DATES.julyPayment}</span>
            </div>
          </div>
        ) : (
          <div className={deadlines()}>
            <div className={deadline()}>
              <h4 className={deadlineName()}>{january}</h4>
              <Money fractionDigits={0} size="md" value={plans.allAtOnce.january.amount} />
              <span className={caption()}>{PAYMENT_DATES.januaryOnlyNothingAhead}</span>
            </div>
          </div>
        )}
        <p className={intro()}>{noPaymentsMadeLine(taxYear)}</p>
      </div>
    </Card>
  );
};
