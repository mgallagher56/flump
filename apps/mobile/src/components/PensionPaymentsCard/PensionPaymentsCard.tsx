import { PENSION_PAYMENTS, pensionPaymentLines } from "@flump/copy/pensionPayments";
import type { PensionPaymentsSummary } from "@flump/finance-engine/self-assessment";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { DataList } from "../DataList/DataList";
import { formatWholePounds, spokenPounds } from "../Money/Money";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./PensionPaymentsCard.styles";

export interface PensionPaymentsCardProps {
  /** The engine's figures for the year (`pensionPaymentsSummary`). */
  payments: PensionPaymentsSummary;
  onAdd: () => void;
  /** Defaults to "pension-payments". */
  testID?: string;
}

const row = (id: string, label: string, amount: number) => ({
  id,
  label,
  figure: formatWholePounds(amount),
  spoken: spokenPounds(amount),
});

/**
 * Web's `PensionPaymentsPanel`: the year's payments into the person's own pension, the provider's
 * top-up, the two together and, with an estimate, the extra relief in the bill.
 */
export function PensionPaymentsCard({
  payments,
  onAdd,
  testID = "pension-payments",
}: PensionPaymentsCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { note } = payments;
  const lines = note ? pensionPaymentLines(note, "page") : [PENSION_PAYMENTS.noEstimate];
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader title={PENSION_PAYMENTS.title} description={PENSION_PAYMENTS.description} />
      <DataList
        rows={[
          row("paid", PENSION_PAYMENTS.paid, payments.paid),
          row("top-up", PENSION_PAYMENTS.topUp, payments.topUp),
          row("total", PENSION_PAYMENTS.total, payments.withTopUp),
          ...(note ? [row("extra-relief", PENSION_PAYMENTS.extraRelief, note.extraRelief)] : []),
        ]}
        testID={`${testID}-figures`}
      />
      {lines.length > 0 ? (
        <View style={styles.group}>
          {lines.map((line) => (
            <Text key={line} textStyle="body.sm" color="secondary" tabular>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      <Button
        label={PENSION_PAYMENTS.add}
        icon="plus"
        variant="outline"
        size="sm"
        style={styles.action}
        testID={`${testID}-add`}
        onPress={onAdd}
      />
    </View>
  );
}
