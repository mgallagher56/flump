import { selfAssessmentPaymentPlans } from "@flump/finance-engine";
import type { PaymentsOnAccountReason, SelfAssessmentPaymentPlanKind } from "@flump/finance-engine";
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

const dateFormat = new Intl.DateTimeFormat("en-GB", {
  day: "numeric",
  month: "long",
  year: "numeric",
  timeZone: "UTC",
});

const formatDue = (isoDate: string) => dateFormat.format(new Date(`${isoDate}T00:00:00Z`));

const PLAN_LABEL: Record<SelfAssessmentPaymentPlanKind, string> = {
  paymentsOnAccount: "Payments on account",
  allAtOnce: "All at once",
};

/** Why the engine expects the plan it does, said once under the choice. */
const EXPECTED_REASON: Record<PaymentsOnAccountReason, string> = {
  due: "HMRC usually asks for payments on account when the bill is £1,000 or more, so this estimate expects them.",
  "bill-under-threshold":
    "HMRC does not usually ask for payments on account when the bill is under £1,000, so this estimate expects one payment.",
  "mostly-taken-at-source":
    "HMRC does not usually ask for payments on account when more than 80% of your tax for the year is taken at source, so this estimate expects one payment.",
};

/**
 * Under "All at once" when the engine expects payments on account: when HMRC asks for them, so the
 * choice does not read as a way out of them. A fact, not advice (advice-boundary R2).
 */
const ALL_AT_ONCE_WHEN_DUE =
  "HMRC asks for payments on account when the bill is £1,000 or more and less than 80% of your tax for the year was taken at source.";

/** The engine's January amounts take it that nothing was paid on account towards this year. */
const noPaymentsMadeLine = (taxYear: string) =>
  `Assumes you made no payments on account for ${taxYear}.`;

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
  const optionLabel = (kind: SelfAssessmentPaymentPlanKind) =>
    kind === plans.expected ? `${PLAN_LABEL[kind]} (expected)` : PLAN_LABEL[kind];
  const january = formatDue(plans.allAtOnce.january.date);

  return (
    <Card grain="standard" as="section" data-testid="payments-on-account-card" padding="lg">
      <div className={body()}>
        <h3 className={title()}>Payment dates</h3>
        <SegmentedControl<SelfAssessmentPaymentPlanKind>
          data-testid="payment-plan-choice"
          hideLegend
          legend="How the bill is paid"
          options={[
            { value: "paymentsOnAccount", label: optionLabel("paymentsOnAccount") },
            { value: "allAtOnce", label: optionLabel("allAtOnce") },
          ]}
          value={plan}
          onValueChange={setChosen}
        />
        <p className={intro()}>
          {plan === "allAtOnce" && plans.expected === "paymentsOnAccount"
            ? ALL_AT_ONCE_WHEN_DUE
            : EXPECTED_REASON[plans.reason]}
        </p>
        {plan === "paymentsOnAccount" ? (
          <div className={deadlines()}>
            <div className={deadline()}>
              <h4 className={deadlineName()}>Due {january}</h4>
              <Money fractionDigits={0} size="md" value={plans.paymentsOnAccount.january.amount} />
              <span className={caption()}>
                This year&apos;s bill plus the first payment towards next year
              </span>
            </div>
            <div className={deadline()}>
              <h4 className={deadlineName()}>Due {formatDue(plans.paymentsOnAccount.july.date)}</h4>
              <Money fractionDigits={0} size="md" value={plans.paymentsOnAccount.july.amount} />
              <span className={caption()}>Second payment on account</span>
            </div>
          </div>
        ) : (
          <div className={deadlines()}>
            <div className={deadline()}>
              <h4 className={deadlineName()}>Due {january}</h4>
              <Money fractionDigits={0} size="md" value={plans.allAtOnce.january.amount} />
              <span className={caption()}>
                One payment for this year&apos;s bill, with nothing towards next year
              </span>
            </div>
          </div>
        )}
        <p className={intro()}>{noPaymentsMadeLine(taxYear)}</p>
      </div>
    </Card>
  );
};
