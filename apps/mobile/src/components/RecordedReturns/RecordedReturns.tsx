import {
  assumedReturnLine,
  assumesPaidIn,
  formatReturn,
  investmentReturnsSummary,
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
import { CollapsibleSection } from "../CollapsibleSection/CollapsibleSection";
import { DataList } from "../DataList/DataList";
import { Text } from "../Text/Text";
import { createStyles } from "./RecordedReturns.styles";

export interface RecordedReturnsProps {
  /** The engine's `selectRecordedReturns` rows, one per saved investment account. */
  rows: ReadonlyArray<RecordedReturnRow>;
  /** Defaults to "recorded-returns". */
  testID?: string;
}

/**
 * The Savings page's "Estimated return from your recorded balances", as web's `InvestmentReturns`
 * and `RecordedReturn` (E12 S12): one card per investment account with the return worked out from
 * its recorded months by the engine (`estimateRecordedReturn`), per year and overall, the
 * contribution it assumes and the standard investment line. A past figure, never a prediction. A
 * fall shows with a minus sign in the ordinary text colour. The person's own assumed return is a
 * separate line outside the card, so the two are not compared by placement. Nothing without an
 * investment account. Supplementary (collapsible sections spec, 9 Dec 2026): closed to how many
 * accounts it covers, remembered on this phone.
 */
export function RecordedReturns({ rows, testID = "recorded-returns" }: RecordedReturnsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (rows.length === 0) {
    return null;
  }
  return (
    <CollapsibleSection
      title={RETURNS.heading}
      summary={investmentReturnsSummary(rows.length)}
      tile={{ name: "chart-line", tone: "sage" }}
      persistKey="savings.investment-returns"
      testID={testID}
    >
      {rows.map((row) => (
        <View key={row.id} style={styles.account} testID={`${testID}-${row.id}`}>
          <Card padding="md" style={styles.card}>
            <Text accessibilityRole="header" textStyle="heading.sm">
              {row.name}
            </Text>
            <Result row={row} testID={`${testID}-${row.id}`} />
          </Card>
          {row.assumed !== null ? (
            <Text
              textStyle="body.sm"
              color="secondary"
              tabular
              testID={`${testID}-${row.id}-assumed`}
            >
              {assumedReturnLine(row.assumed)}
            </Text>
          ) : null}
        </View>
      ))}
    </CollapsibleSection>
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
