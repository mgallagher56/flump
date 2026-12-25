import type { BusinessPaymentDto } from "@flump/api-contract";
import { BUSINESS_PAGE as COPY, businessOwedLabel, businessRepayLabel } from "@flump/copy/business";
import { owedByPerson } from "@flump/finance-engine/business-costs";
import type { OwedToPerson } from "@flump/finance-engine/business-costs";
import { useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Business.styles";

export interface OwedBackProps {
  payments: ReadonlyArray<BusinessPaymentDto>;
  money: (amount: number) => string;
  shared: boolean;
  nameOf: (memberId: string | null) => string | null;
  onRepay: (debt: OwedToPerson) => void;
}

export function OwedBack({ payments, money, shared, nameOf, onRepay }: OwedBackProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const owed = owedByPerson(payments);
  const [first] = owed;
  if (!first) {
    return null;
  }
  return (
    <View style={styles.section}>
      <SectionHeader
        title={shared ? COPY.owedToAllTitle : COPY.owedTitle}
        description={shared ? COPY.owedToAllDescription : COPY.owedDescription}
        tile={{ name: "hand-coins", tone: "rose" }}
        testID="business-owed"
      />
      <Card padding="none">
        {owed.map((debt, i) => (
          <SplitRow
            key={debt.memberId ?? "owner"}
            label={businessOwedLabel(debt.owedCount, nameOf(debt.memberId))}
            figure={money(debt.owedBack)}
            divided={i > 0}
            action={
              shared
                ? {
                    label: COPY.repay,
                    accessibilityLabel: businessRepayLabel(nameOf(debt.memberId)),
                    onPress: () => onRepay(debt),
                  }
                : undefined
            }
            testID={shared ? `business-owed-${debt.memberId ?? "owner"}` : "business-owed-total"}
          />
        ))}
      </Card>
      {shared ? null : (
        <Button
          label={COPY.repay}
          variant="secondary"
          testID="business-repay"
          onPress={() => onRepay(first)}
        />
      )}
    </View>
  );
}
