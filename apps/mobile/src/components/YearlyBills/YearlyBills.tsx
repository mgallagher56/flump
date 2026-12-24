import { budgetMonthLabel, perFrequency } from "@flump/copy/budget";
import { BILLS_CARD, DUE_MONTHS } from "@flump/copy/budgetBills";
import type { BudgetBills } from "@flump/finance-engine/budget";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { DataList } from "../DataList/DataList";
import { formatWholePounds } from "../Money/Money";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./YearlyBills.styles";

export interface YearlyBillsProps {
  bills: BudgetBills;
  onAddMonths?: (id: string) => void;
  testID?: string;
}

const TILE = { name: "calendar-check", tone: "rose" } as const;

export function YearlyBills({ bills, onAddMonths, testID = "budget-bills" }: YearlyBillsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const noMonth = onAddMonths ? bills.noMonth : [];
  if (bills.months.length === 0 && noMonth.length === 0) {
    return null;
  }
  return (
    <View style={styles.section} testID={testID}>
      <SectionHeader
        title={BILLS_CARD.title}
        description={BILLS_CARD.description}
        tile={TILE}
        testID={`${testID}-header`}
      />
      {bills.months.length > 0 ? (
        <>
          <Card>
            <View style={styles.setAside}>
              <Text textStyle="label.md" color="secondary">
                {BILLS_CARD.setAside}
              </Text>
              <Text textStyle="heading.md" tabular testID={`${testID}-monthly`}>
                {formatWholePounds(bills.monthly)}
              </Text>
              <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-starting`}>
                {bills.startingAmount > 0
                  ? `${formatWholePounds(bills.startingAmount)} ${BILLS_CARD.startingAmountAfter}`
                  : BILLS_CARD.covered}
              </Text>
            </View>
          </Card>
          <DataList
            rows={bills.months.flatMap(({ month, bills: due }) =>
              due.map((bill) => ({
                id: `${month}-${bill.id}`,
                label: bill.name,
                figure: formatWholePounds(bill.amount),
                note: budgetMonthLabel(month),
              })),
            )}
            testID={`${testID}-list`}
          />
        </>
      ) : null}
      {noMonth.length > 0 && onAddMonths ? (
        <View style={styles.group} testID={`${testID}-no-month`}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {BILLS_CARD.noMonthTitle}
          </Text>
          <Text color="secondary">{BILLS_CARD.noMonthDescription}</Text>
          {noMonth.map((bill) => (
            <Card key={bill.id}>
              <View style={styles.setAside}>
                <Text wholeWords>{bill.name}</Text>
                <Text textStyle="body.sm" color="secondary" tabular>
                  {`${formatWholePounds(bill.amount)} ${perFrequency("annual")}`}
                </Text>
                <Button
                  label={DUE_MONTHS.add}
                  accessibilityLabel={`${DUE_MONTHS.add}, ${bill.name}`}
                  size="sm"
                  style={styles.start}
                  testID={`${testID}-add-months-${bill.id}`}
                  variant="outline"
                  onPress={() => onAddMonths(bill.id)}
                />
              </View>
            </Card>
          ))}
        </View>
      ) : null}
    </View>
  );
}
