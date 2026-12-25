import type { BusinessMoneyInDto, BusinessPaymentDto } from "@flump/api-contract";
import { BUSINESS_PHONE } from "@flump/copy/business";
import {
  BUSINESS_MONEY as COPY,
  businessMoneyInLine,
  businessMonthName,
  businessMonthSums,
  businessMonthWord,
} from "@flump/copy/businessMoney";
import { businessMonths } from "@flump/finance-engine/business-money";
import type { BusinessMonth } from "@flump/finance-engine/business-money";
import { formatDate } from "@flump/format";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { CollapsibleDrawer } from "../../components/CollapsibleDrawer/CollapsibleDrawer";
import { EmptyState } from "../../components/EmptyState/EmptyState";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Business.styles";

export interface MoneyInPageProps {
  /** Latest first. */
  moneyIn: ReadonlyArray<BusinessMoneyInDto>;
  payments: ReadonlyArray<BusinessPaymentDto>;
  today: string;
  money: (amount: number) => string;
  onAdd: () => void;
  onOpen: (moneyIn: BusinessMoneyInDto) => void;
}

const VISIBLE = 8;
const VISIBLE_MONTHS = 6;

const hasAnything = ({ earned, paid, putIn }: BusinessMonth) => earned > 0 || paid > 0 || putIn > 0;

interface LongListProps {
  rows: ReadonlyArray<ReactNode>;
  visible: number;
  label: string;
  testID: string;
}

function LongList({ rows, visible, label, testID }: LongListProps) {
  return (
    <Card padding="none">
      {rows.slice(0, visible)}
      {rows.length > visible ? (
        <CollapsibleDrawer
          inset
          label={label}
          openLabel={BUSINESS_PHONE.fewerPayments}
          testID={testID}
        >
          {rows.slice(visible)}
        </CollapsibleDrawer>
      ) : null}
    </Card>
  );
}

export function MoneyInPage({ moneyIn, payments, today, money, onAdd, onOpen }: MoneyInPageProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const months = businessMonths({ payments, moneyIn }, today).filter(hasAnything);

  const rowOf = (item: BusinessMoneyInDto, i: number) => (
    <SplitRow
      key={item.id}
      label={item.name}
      detail={businessMoneyInLine(item, formatDate)}
      figure={money(item.amount)}
      divided={i > 0}
      onPress={() => onOpen(item)}
      accessibilityHint={BUSINESS_PHONE.openMoneyIn}
      testID={`business-money-in-${item.id}`}
    />
  );
  const monthRow = (month: BusinessMonth, i: number) => (
    <SplitRow
      key={month.month}
      label={businessMonthName(month.month)}
      detail={businessMonthSums(month, money)}
      figure={money(Math.abs(month.earned - month.paid))}
      figureDetail={businessMonthWord(month)}
      divided={i > 0}
      testID={`business-month-${month.month}`}
    />
  );
  return (
    <>
      <View style={styles.section}>
        <SectionHeader
          title={COPY.allTitle}
          tile={{ name: "coins", tone: "rose" }}
          testID="business-money-in"
          action={
            <Button
              label={COPY.add}
              icon="plus"
              variant="secondary"
              size="sm"
              testID="business-add-money-in"
              onPress={onAdd}
            />
          }
        />
        {moneyIn.length > 0 ? (
          <LongList
            rows={moneyIn.map(rowOf)}
            visible={VISIBLE}
            label={BUSINESS_PHONE.allMoneyIn}
            testID="business-older-money-in"
          />
        ) : (
          <EmptyState
            title={COPY.noneTitle}
            description={COPY.noneDescription}
            testID="business-no-money-in"
          />
        )}
      </View>
      {months.length > 0 ? (
        <View style={styles.section}>
          <SectionHeader
            title={COPY.monthsTitle}
            description={COPY.monthsDescription}
            tile={{ name: "chart-line", tone: "rose" }}
            testID="business-months"
          />
          <LongList
            rows={months.map(monthRow)}
            visible={VISIBLE_MONTHS}
            label={BUSINESS_PHONE.allMonths}
            testID="business-older-months"
          />
        </View>
      ) : null}
    </>
  );
}
