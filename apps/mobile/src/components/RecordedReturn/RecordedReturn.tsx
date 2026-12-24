import {
  assumedReturnLine,
  assumesPaidIn,
  formatReturn,
  overallLabel,
  RETURNS,
  unreliableSentence,
  yearLabel,
} from "@flump/copy/savings";
import { INVESTMENT_RISK_NOTICE } from "@flump/finance-engine/disclaimers";
import type { RecordedReturnRow } from "@flump/finance-engine/savings";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { DataList } from "../DataList/DataList";
import { Text } from "../Text/Text";
import { createStyles } from "./RecordedReturn.styles";

export interface RecordedReturnProps {
  heading: string;
  row: RecordedReturnRow;
  testID: string;
}

export function RecordedReturn({ heading, row, testID }: RecordedReturnProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.account} testID={testID}>
      <Card padding="md" style={styles.card}>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {heading}
        </Text>
        <Result row={row} testID={testID} />
      </Card>
      {row.assumed !== null ? (
        <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-assumed`}>
          {assumedReturnLine(row.assumed)}
        </Text>
      ) : null}
    </View>
  );
}

function Result({ row, testID }: { row: RecordedReturnRow; testID: string }) {
  const { result } = row;
  if (result.status === "not-enough-history") {
    return (
      <Text color="secondary" testID={`${testID}-note`}>
        {RETURNS.notEnough}
      </Text>
    );
  }
  if (result.status === "unreliable") {
    return (
      <Text color="secondary" tabular testID={`${testID}-note`}>
        {unreliableSentence(result)}
      </Text>
    );
  }
  return (
    <>
      <DataList
        rows={[
          ...result.years.map((y) => ({
            id: String(y.year),
            label: yearLabel(y.year, y.months),
            figure: formatReturn(y.return),
          })),
          {
            id: "overall",
            label: overallLabel(result.overall.months, result.overall.annualised),
            figure: formatReturn(result.overall.return),
          },
        ]}
        testID={`${testID}-figures`}
      />
      <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-paid-in`}>
        {assumesPaidIn(result.monthlyContribution)}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {INVESTMENT_RISK_NOTICE}
      </Text>
    </>
  );
}
