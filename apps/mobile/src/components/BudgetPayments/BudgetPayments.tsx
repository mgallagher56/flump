import { exactMoney } from "@flump/copy/budget";
import { PAYMENTS_CARD } from "@flump/copy/budgetPayments";
import type { BudgetMonth, BudgetPayments as Payments } from "@flump/finance-engine/budget";
import { ordinalDay } from "@flump/format";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DataList } from "../DataList/DataList";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { createStyles } from "./BudgetPayments.styles";

export interface BudgetPaymentsProps extends Payments {
  month: BudgetMonth;
  testID?: string;
}

const TILE = { name: "calendar-check", tone: "rose" } as const;

export function BudgetPayments({
  payments,
  withoutDay,
  month,
  testID = "budget-payments",
}: BudgetPaymentsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (payments.length === 0) {
    return null;
  }
  return (
    <View style={styles.section} testID={testID}>
      <SectionHeader
        title={PAYMENTS_CARD.title}
        description={PAYMENTS_CARD.description(month, withoutDay)}
        tile={TILE}
        testID={`${testID}-header`}
      />
      <DataList
        rows={payments.map(({ id, name, day, amount }) => ({
          id,
          label: name,
          figure: exactMoney(amount),
          note: ordinalDay(day),
        }))}
        testID={`${testID}-list`}
      />
    </View>
  );
}
