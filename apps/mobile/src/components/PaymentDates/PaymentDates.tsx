import { dueOn, PAYMENT_DATES } from "@flump/copy/selfAssessment";
import type { SelfAssessmentPaymentDates } from "@flump/finance-engine/self-assessment";
import { useMemo } from "react";
import { View } from "react-native";
import { factGridStyles } from "../../theme/factGrid";
import { usePageLayout } from "../../theme/pageColumn";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { Money, spokenPounds } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./PaymentDates.styles";

export interface PaymentDatesProps {
  /** The engine's schedule (`selfAssessmentPaymentDates`): its dates, amounts and reason. */
  payments: SelfAssessmentPaymentDates;
  /** Defaults to "payment-dates". */
  testID?: string;
}

/**
 * When the estimated bill is paid, as web's `PaymentsOnAccountCard`: 31 January and 31 July after
 * the tax year, each read as one item ("Due 31 January 2028, £4,068, This year's bill plus the
 * first payment towards next year"). The dates, the £1,000 and 80% rules and the amounts come
 * from the engine; this card only lays them out. Neutral throughout: a deadline is a fact. On a
 * wide page the two dates sit side by side, 12 apart, as web's deadlines from `sm`; anywhere else
 * one under the other, as before.
 */
export function PaymentDates({ payments, testID = "payment-dates" }: PaymentDatesProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { wide } = usePageLayout();
  const grid = useMemo(() => factGridStyles(theme, 2, "3", "3"), [theme]);
  const withPayments = payments.paymentsOnAccountDue;
  const january = dueOn(payments.january.date);
  const july = dueOn(payments.july.date);
  const januaryCaption = withPayments
    ? PAYMENT_DATES.januaryWithPayment
    : PAYMENT_DATES.januaryOnly;
  const julyCaption = withPayments
    ? PAYMENT_DATES.julyPayment
    : payments.reason === "mostly-taken-at-source"
      ? PAYMENT_DATES.noJulyTakenAtSource
      : PAYMENT_DATES.noJulyUnderThreshold;
  const julyAmount = withPayments ? payments.july.amount : null;
  return (
    <Card testID={testID} padding="lg">
      <View style={styles.body}>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {PAYMENT_DATES.title}
        </Text>
        {withPayments ? (
          <Text textStyle="body.sm" color="secondary" testID={`${testID}-intro`}>
            {PAYMENT_DATES.intro}
          </Text>
        ) : null}
        <View style={wide ? grid.grid : styles.deadlines} testID={`${testID}-deadlines`}>
          <View
            accessible
            accessibilityLabel={`${january}, ${spokenPounds(payments.january.amount)}, ${januaryCaption}`}
            style={wide ? [styles.deadline, grid.cell] : styles.deadline}
            testID={`${testID}-january`}
          >
            <Text textStyle="label.md" tabular testID={`${testID}-january-date`}>
              {january}
            </Text>
            <Money value={payments.january.amount} testID={`${testID}-january-amount`} />
            <Text textStyle="body.sm" color="secondary">
              {januaryCaption}
            </Text>
          </View>
          <View
            accessible
            accessibilityLabel={
              julyAmount === null
                ? `${july}, ${julyCaption}`
                : `${july}, ${spokenPounds(julyAmount)}, ${julyCaption}`
            }
            style={wide ? [styles.deadline, grid.cell] : styles.deadline}
            testID={`${testID}-july`}
          >
            <Text textStyle="label.md" tabular testID={`${testID}-july-date`}>
              {july}
            </Text>
            {julyAmount === null ? null : (
              <Money value={julyAmount} testID={`${testID}-july-amount`} />
            )}
            <Text textStyle="body.sm" color="secondary">
              {julyCaption}
            </Text>
          </View>
        </View>
      </View>
    </Card>
  );
}
