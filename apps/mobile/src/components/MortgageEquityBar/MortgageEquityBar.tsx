import { HOME_EQUITY, HOME_EQUITY_BAR, homeEquityBarValue } from "@flump/copy/homeEquity";
import type { HomeEquityParts } from "@flump/finance-engine/mortgage";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { formatWholePounds, Money } from "../Money/Money";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./MortgageEquityBar.styles";

export interface MortgageEquityBarProps {
  /** The engine's `homeEquityParts`. */
  parts: HomeEquityParts;
  /** A buy to let: a property, not a home. */
  isProperty: boolean;
  /** Whose share the amounts are, when the home or the mortgage is joint. */
  shareNote: string | null;
  /** The home is joint: its value is the person's share. */
  isShare: boolean;
  testID?: string;
}

/** Web's `MortgageEquityBar`: the home split into what is owed on it and the equity, with its key. */
export function MortgageEquityBar({
  parts: { home, owed, equity, owedFraction },
  isProperty,
  shareNote,
  isShare,
  testID = "mortgage-equity-bar",
}: MortgageEquityBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const rows = [
    { part: "owed", label: HOME_EQUITY_BAR.owed, amount: owed },
    { part: "equity", label: HOME_EQUITY.label, amount: equity },
  ] as const;
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader
        title={isProperty ? HOME_EQUITY_BAR.propertyTitle : HOME_EQUITY_BAR.title}
        description={HOME_EQUITY_BAR.description}
        tile={{ name: "house", tone: "teal" }}
      />
      <Card>
        <View style={styles.stack}>
          <Text textStyle="body.sm" color="secondary" tabular>
            {homeEquityBarValue(formatWholePounds(home), {
              isProperty,
              isShare,
            })}
          </Text>
          <View {...SAID_BY_CHART} style={styles.track} testID={`${testID}-track`}>
            <View
              style={[styles.owed, { flexGrow: owedFraction }]}
              testID={`${testID}-part-owed`}
            />
            {equity > 0 ? (
              <View
                style={[styles.equity, { flexGrow: 1 - owedFraction }]}
                testID={`${testID}-part-equity`}
              />
            ) : null}
          </View>
          <View style={styles.facts}>
            {rows.map(({ part, label, amount }) => (
              <View
                key={part}
                accessible
                accessibilityLabel={`${label}, ${formatWholePounds(amount)}`}
                style={styles.row}
                testID={`${testID}-${part}`}
              >
                <View style={[styles.swatch, styles[part]]} />
                <View style={styles.fact}>
                  <Text>{label}</Text>
                  <Money value={amount} size="md" />
                </View>
              </View>
            ))}
          </View>
          {shareNote ? (
            <Text textStyle="body.sm" color="secondary" tabular>
              {shareNote}
            </Text>
          ) : null}
        </View>
      </Card>
    </View>
  );
}
