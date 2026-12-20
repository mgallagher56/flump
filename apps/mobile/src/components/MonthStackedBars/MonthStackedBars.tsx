import { useMemo, useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import Svg, { Rect } from "react-native-svg";
import type { StackedChart } from "../../features/accounts/holdingsChart";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Text } from "../Text/Text";
import {
  BAR_GAP_SHARE,
  BARS_HEIGHT,
  CARRIED_BAR,
  createStyles,
  RECORDED_FILL_OPACITY,
} from "./MonthStackedBars.styles";

export interface MonthStackedBarsProps {
  chart: StackedChart;
  /** Names the chart for a screen reader, as web's hidden figure title ("What you own by month"). */
  title: string;
  /** The chart's text alternative, read after the title, as web's figure description. */
  summary: string;
  /** The key's spoken name ("What you own: chart key"), as web's legend label. */
  keyLabel: string;
  testID?: string;
}

/** The tallest stack, so every bar is drawn on one scale from zero (web's `stackMax`). */
function stackMax(chart: StackedChart): number {
  return chart.months.reduce(
    (max, m) =>
      Math.max(
        max,
        chart.series.reduce((sum, s) => sum + Math.max(m.values[s.key] ?? 0, 0), 0),
      ),
    0,
  );
}

/**
 * Stacked bars, one per month, as web's `MonthStackedBars` on a phone without its axes: each
 * series in its fixed colour from the bottom up, a carried month lighter with a dashed edge (the
 * summary says so in words), and a key naming every series. A screen reader meets one image named by
 * the title and summary, then the key; the figures are in the section's "Show data" list.
 */
export function MonthStackedBars({
  chart,
  title,
  summary,
  keyLabel,
  testID = "month-stacked-bars",
}: MonthStackedBarsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const max = stackMax(chart);
  const count = chart.months.length;
  const slot = count > 0 ? width / count : 0;
  const barWidth = slot * (1 - BAR_GAP_SHARE);
  return (
    <View style={styles.base} testID={testID}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={[title, summary].filter(Boolean).join(". ")}
        onLayout={onLayout}
        style={styles.drawing}
        testID={`${testID}-figure`}
      >
        {width > 0 && max > 0 ? (
          <Svg
            width={width}
            height={BARS_HEIGHT}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {chart.months.flatMap((m, i) => {
              let top = BARS_HEIGHT;
              return chart.series.map((s) => {
                const value = Math.max(m.values[s.key] ?? 0, 0);
                const height = (value / max) * BARS_HEIGHT;
                top -= height;
                if (height <= 0) {
                  return null;
                }
                const color = theme.colors[s.color];
                return (
                  <Rect
                    key={`${m.month}-${s.key}`}
                    testID={`${testID}-bar-${i}-${s.key}`}
                    x={i * slot + (slot - barWidth) / 2}
                    y={top}
                    width={barWidth}
                    height={height}
                    fill={color}
                    fillOpacity={m.carried ? CARRIED_BAR.fillOpacity : RECORDED_FILL_OPACITY}
                    stroke={m.carried ? color : "none"}
                    strokeWidth={m.carried ? CARRIED_BAR.strokeWidth : 0}
                    strokeDasharray={m.carried ? CARRIED_BAR.dash : undefined}
                  />
                );
              });
            })}
          </Svg>
        ) : null}
      </View>
      <View
        accessible
        accessibilityLabel={`${keyLabel}: ${chart.series.map((s) => s.name).join(", ")}`}
        style={styles.key}
        testID={`${testID}-key`}
      >
        {chart.series.map((s) => (
          <View key={s.key} style={styles.keyItem}>
            <View style={[styles.swatch, { backgroundColor: theme.colors[s.color] }]} />
            <Text textStyle="body.sm" color="secondary">
              {s.name}
            </Text>
          </View>
        ))}
      </View>
    </View>
  );
}
