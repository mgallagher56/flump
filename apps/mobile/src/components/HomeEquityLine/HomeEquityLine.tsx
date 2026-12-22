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
  testID?: string;
}

/**
 * Web's `HomeEquityLine` as setup shows it: "Your equity", the home value less the mortgage,
 * worked out by the engine (`estimateHomeEquity`). Setup asks no share, so it is the whole home's
 * and there is no share line. Read-only and neutral: a negative figure has a minus sign in the
 * normal text colour, with no warning tone.
 */
export function HomeEquityLine({
  homeValue,
  mortgageBalance = null,
  testID = "home-equity-line",
}: HomeEquityLineProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const equity = estimateHomeEquity({ homeValue, mortgageBalance });
  if (!equity) {
    return null;
  }
  return (
    <View style={styles.row} testID={testID}>
      <Text textStyle="label.md" color="secondary">
        {HOME_EQUITY.label}
      </Text>
      <Money value={equity.yours} size="md" testID={`${testID}-value`} />
    </View>
  );
}
