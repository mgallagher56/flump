import {
  dueOn,
  noPaymentsMadeLine,
  PAYMENT_DATES,
  paymentPlanLabel,
  paymentPlanReason,
} from "@flump/copy/selfAssessment";
import type {
  SelfAssessmentPaymentPlanKind,
  SelfAssessmentPaymentPlans,
} from "@flump/finance-engine/self-assessment";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { factGridStyles } from "../../theme/factGrid";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { Money, spokenPounds } from "../Money/Money";
import { OptionList } from "../OptionList/OptionList";
import { Text } from "../Text/Text";
import { createStyles } from "./PaymentDates.styles";

export interface PaymentDatesProps {
  /** Both ways of paying the bill, and which one the estimate expects. */
  plans: SelfAssessmentPaymentPlans;
  /** The tax year the bill is for. */
  taxYear: string;
  /** Defaults to "payment-dates". */
  testID?: string;
}

const PLANS = ["paymentsOnAccount", "allAtOnce"] as const;

/**
 * When the estimated bill is paid, as web's `PaymentsOnAccountCard`: a choice between payments on
 * account and paying all at once, starting on the one the estimate expects. The choice changes only
 * what this card shows and is never saved. Each date is read as one item ("Due 31 January 2028,
 * £4,068, This year's bill plus the first payment towards next year"). Neutral throughout: a
 * deadline is a fact. On a wide page the two dates sit side by side, 12 apart; anywhere else one
 * under the other.
 */
export function PaymentDates({ plans, taxYear, testID = "payment-dates" }: PaymentDatesProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { wide } = usePageLayout();
  const grid = useMemo(() => factGridStyles(theme, 2, "3", "3"), [theme]);
  // Null follows the expected plan, so a new estimate moves with it.
  const [chosen, setChosen] = useState<SelfAssessmentPaymentPlanKind | null>(null);
  const plan = chosen ?? plans.expected;
  const { january, july } = plans.paymentsOnAccount;
  const dates =
    plan === "paymentsOnAccount"
      ? [
          { key: "january", ...january, caption: PAYMENT_DATES.januaryWithPayment },
          { key: "july", ...july, caption: PAYMENT_DATES.julyPayment },
        ]
      : [
          {
            key: "january",
            ...plans.allAtOnce.january,
            caption: PAYMENT_DATES.januaryOnlyNothingAhead,
          },
        ];
  return (
    <Card testID={testID} padding="lg">
      <View style={styles.body}>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {PAYMENT_DATES.title}
        </Text>
        <OptionList
          label={PAYMENT_DATES.choice}
          labelHidden
          variant="segmented"
          options={PLANS.map((value) => ({
            value,
            label: paymentPlanLabel(value, plans.expected),
          }))}
          value={plan}
          onChange={setChosen}
          testID={`${testID}-plan`}
        />
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-reason`}>
          {paymentPlanReason(plan, plans)}
        </Text>
        <View style={wide ? grid.grid : styles.deadlines} testID={`${testID}-deadlines`}>
          {dates.map(({ key, date, amount, caption }) => (
            <View
              key={key}
              accessible
              accessibilityLabel={`${dueOn(date)}, ${spokenPounds(amount)}, ${caption}`}
              style={wide ? [styles.deadline, grid.cell] : styles.deadline}
              testID={`${testID}-${key}`}
            >
              <Text textStyle="label.md" tabular testID={`${testID}-${key}-date`}>
                {dueOn(date)}
              </Text>
              <Money value={amount} testID={`${testID}-${key}-amount`} />
              <Text textStyle="body.sm" color="secondary">
                {caption}
              </Text>
            </View>
          ))}
        </View>
        <Text textStyle="body.sm" color="secondary" tabular>
          {noPaymentsMadeLine(taxYear)}
        </Text>
      </View>
    </Card>
  );
}
