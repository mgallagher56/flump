import type { BusinessOverviewResponse } from "@flump/api-contract";
import { BUSINESS_PHONE } from "@flump/copy/business";
import {
  BUSINESS_BALANCE as COPY,
  businessBalanceTyped,
  businessMonthsLine,
} from "@flump/copy/businessMoney";
import { businessBalanceToday, businessMonthsCovered } from "@flump/finance-engine/business-money";
import { formatDate } from "@flump/format";
import { useMemo } from "react";
import { View } from "react-native";
import { Button } from "../../components/Button/Button";
import { Card } from "../../components/Card/Card";
import { SectionHeader } from "../../components/SectionHeader/SectionHeader";
import { SplitRow } from "../../components/SplitRow/SplitRow";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { createStyles } from "./Business.styles";

export interface BankBalanceProps {
  data: BusinessOverviewResponse;
  today: string;
  money: (amount: number) => string;
  onType: () => void;
  onSeeMoneyIn: () => void;
}

export function BankBalance({ data, today, money, onType, onSeeMoneyIn }: BankBalanceProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const saved = data.business?.balance ?? null;
  const now = saved ? businessBalanceToday(saved, data, today).amount : null;
  const months = now === null ? null : businessMonthsCovered(now, data.costs);
  return (
    <View style={styles.section}>
      <SectionHeader
        title={COPY.title}
        description={saved ? COPY.description : COPY.noneDescription}
        tile={{ name: "landmark", tone: "rose" }}
        testID="business-balance"
      />
      {saved && now !== null ? (
        <Card padding="none">
          <SplitRow
            label={COPY.today}
            detail={businessBalanceTyped(money(saved.amount), formatDate(saved.date))}
            figure={money(now)}
            testID="business-balance-today"
          />
          {months === null ? null : (
            <SplitRow
              divided
              label={COPY.covered}
              detail={COPY.coveredExplain}
              figure={businessMonthsLine(months)}
              testID="business-balance-months"
            />
          )}
        </Card>
      ) : null}
      <Button
        label={saved ? COPY.update : COPY.add}
        variant="secondary"
        testID="business-balance-open"
        onPress={onType}
      />
      <Button
        label={BUSINESS_PHONE.seeMoneyIn}
        variant="ghost"
        testID="business-see-money-in"
        onPress={onSeeMoneyIn}
      />
    </View>
  );
}
