import { PAY_BAR, PAY_PART_LABELS, payBeforeTaxLine } from "@flump/copy/pay";
import type { FigureWorking as Working, PayShare } from "@flump/finance-engine/pay";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText, useTextScale } from "../../theme/useTextScale";
import { Card } from "../Card/Card";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { figureSize } from "../ChartScale/ChartScale.styles";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import { formatWholePounds, Money } from "../Money/Money";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles, PART_COLOUR } from "./PayBar.styles";

export interface PayBarProps {
  /** The engine's `selectPayShares`. */
  shares: ReadonlyArray<PayShare>;
  /** A month's pay before tax. */
  beforeTax: number;
  beforeTaxWorking: Working;
  /** Under the key: what one pay day brings. */
  children?: ReactNode;
  testID?: string;
}

/** Web's `PayBar`: a month's pay before tax, split into what is kept and what comes off. */
export function PayBar({
  shares,
  beforeTax,
  beforeTaxWorking,
  children,
  testID = "pay-bar",
}: PayBarProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const textScale = useTextScale();
  const large = useLargeText();
  const amountWidth = Math.max(
    0,
    ...shares.map(
      ({ amount }) => figureSize(theme, "body.md", formatWholePounds(amount), textScale).width,
    ),
  );
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader title={PAY_BAR.title} tile={{ name: "coins", tone: "rose" }} />
      <Card>
        <View style={styles.stack}>
          <FigureWorking working={beforeTaxWorking} testID={`${testID}-before-tax-working`}>
            <Text color="secondary" tabular testID={`${testID}-before-tax`}>
              {payBeforeTaxLine(beforeTax)}
            </Text>
          </FigureWorking>
          <View {...SAID_BY_CHART} style={styles.track} testID={`${testID}-track`}>
            {shares.map(({ part, start, end }) => (
              <View
                key={part}
                style={{
                  flexGrow: end - start,
                  backgroundColor: theme.colors[PART_COLOUR[part]],
                }}
                testID={`${testID}-track-${part}`}
              />
            ))}
          </View>
          <View style={styles.facts}>
            {shares.map(({ part, amount, share, working }) => {
              const row = (
                <View
                  accessible
                  accessibilityLabel={`${PAY_PART_LABELS[part]}, ${formatWholePounds(amount)}, ${share}`}
                  style={styles.row}
                  testID={`${testID}-${part}`}
                >
                  <View
                    style={[styles.swatch, { backgroundColor: theme.colors[PART_COLOUR[part]] }]}
                  />
                  <View style={styles.fact}>
                    <Text>{PAY_PART_LABELS[part]}</Text>
                    <View style={styles.figures}>
                      <Text color="secondary" tabular>
                        {share}
                      </Text>
                      <View style={large ? null : [styles.amount, { minWidth: amountWidth }]}>
                        <Money value={amount} size="md" />
                      </View>
                    </View>
                  </View>
                </View>
              );
              return working ? (
                <FigureWorking
                  fill
                  key={part}
                  working={working}
                  testID={`${testID}-${part}-working`}
                >
                  {row}
                </FigureWorking>
              ) : (
                <View key={part}>{row}</View>
              );
            })}
          </View>
          {children}
        </View>
      </Card>
    </View>
  );
}
