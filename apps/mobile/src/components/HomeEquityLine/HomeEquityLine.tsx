import { equityShareSubline } from "@flump/copy/mortgage";
import { HOME_EQUITY } from "@flump/copy/onboarding";
import { estimateHomeEquity } from "@flump/finance-engine/onboarding";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Money } from "../Money/Money";
import { Text } from "../Text/Text";
import { createStyles } from "./HomeEquityLine.styles";

export interface HomeEquityLineProps {
  /** The home value as typed. Nothing shows until it is above 0. */
  homeValue: number | null;
  /** What is still owed on the mortgage. Missing counts as no mortgage. */
  mortgageBalance?: number | null;
  /** On paper with its own dashed rules (the set-up form): no rule, and the figure larger. */
  plain?: boolean;
  homeSharePercent?: number | null;
  mortgageSharePercent?: number | null;
  testID?: string;
}

/**
 * Web's `HomeEquityLine`: "Your equity", the home value less the mortgage, each at the person's
 * share, worked out by the engine (`estimateHomeEquity`), with a line naming a share under 100.
 * Setup asks no share, so there it is the whole home's. Read-only and neutral: a negative figure has a minus sign in the
 * normal text colour, with no warning tone.
 */
export function HomeEquityLine({
  homeValue,
  mortgageBalance = null,
  plain = false,
  homeSharePercent = null,
  mortgageSharePercent = null,
  testID = "home-equity-line",
}: HomeEquityLineProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const equity = estimateHomeEquity({
    homeValue,
    homeSharePercent,
    mortgageBalance,
    mortgageSharePercent,
  });
  if (!equity) {
    return null;
  }
  const share = equityShareSubline(
    homeSharePercent,
    mortgageSharePercent,
    Boolean(mortgageBalance),
  );
  return (
    <View style={plain ? styles.line : [styles.line, styles.ruled]} testID={testID}>
      <Text textStyle="label.md" color={plain ? "primary" : "secondary"}>
        {HOME_EQUITY.label}
      </Text>
      <Money value={equity.yours} size={plain ? "lg" : "md"} testID={`${testID}-value`} />
      {share ? (
        <Text textStyle="body.sm" color="secondary" style={styles.share}>
          {share}
        </Text>
      ) : null}
    </View>
  );
}
