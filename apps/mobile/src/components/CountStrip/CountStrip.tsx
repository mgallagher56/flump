import { useMemo } from "react";
import { View } from "react-native";
import { formatCount } from "../../copy/imports";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Card } from "../Card/Card";
import { Text } from "../Text/Text";
import { createStyles } from "./CountStrip.styles";

interface CountItem {
  /** Names the figure's test id: `<testID>-<key>`. */
  key: string;
  label: string;
  value: number;
}

export interface CountStripProps {
  items: ReadonlyArray<CountItem>;
  /** Defaults to "count-strip". */
  testID?: string;
}

/**
 * The whole-number counts of a review or of what was saved (web's `KpiStrip` of `KpiCard`s on the
 * import pages): each a label over a figure, two to a row and wrapping at large text. Each reads as
 * one item ("New balances: 3"), so a screen reader never meets a lone figure. Counts, not money, so
 * nothing here hides with the amounts.
 */
export function CountStrip({ items, testID = "count-strip" }: CountStripProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      {items.map((item) => (
        <View key={item.key} style={styles.cell}>
          <Card variant="glass" testID={`${testID}-${item.key}`}>
            <View accessible accessibilityLabel={`${item.label}: ${formatCount(item.value)}`}>
              <Text textStyle="body.sm" color="secondary">
                {item.label}
              </Text>
              <Text textStyle="heading.md" tabular>
                {formatCount(item.value)}
              </Text>
            </View>
          </Card>
        </View>
      ))}
    </View>
  );
}
