import type { ChartTick } from "@flump/finance-engine/accounts";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Text } from "../Text/Text";
import { createStyles, figureSize } from "./ChartScale.styles";

export interface ChartScaleProps {
  /** Lowest first, from the engine's `selectChartScale`. */
  ticks: ReadonlyArray<ChartTick>;
  /** From `useScaleGutter`. */
  gutter: number;
  /** The plot's height in points, and the room it keeps clear at the top and bottom. */
  height: number;
  inset: number;
  testID?: string;
}

const MOST_GUTTER = 0.4;

/** The room the labels take left of the plot, or 0 where they would crowd out the line: no scale then. */
export function useScaleGutter(ticks: ReadonlyArray<ChartTick>, width: number): number {
  const theme = useTheme();
  const textScale = useTextScale();
  const labels = ticks.map((t) => figureSize(theme, "label.sm", t.label, textScale).width);
  const gutter = Math.ceil(Math.max(0, ...labels)) + theme.spacing["2"];
  return ticks.length > 0 && gutter <= width * MOST_GUTTER ? gutter : 0;
}

/** At large text the labels would touch, so only the lowest and highest stay. */
function ticksThatFit(ticks: ReadonlyArray<ChartTick>, plotHeight: number, labelHeight: number) {
  const touching = ticks
    .slice(1)
    .some((t, i) => (t.fraction - (ticks[i]?.fraction ?? 0)) * plotHeight < labelHeight);
  return touching ? ticks.filter((_, i) => i === 0 || i === ticks.length - 1) : ticks;
}

/**
 * A chart's value scale: each round amount beside a faint line across the plot, behind the marks.
 * For the eye only: the chart's spoken name and "Show data" carry the figures.
 */
export function ChartScale({
  ticks,
  gutter,
  height,
  inset,
  testID = "chart-scale",
}: ChartScaleProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const labelHeight = figureSize(theme, "label.sm", "", useTextScale()).height;
  const plotHeight = height - inset * 2;
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      style={styles.base}
      testID={testID}
    >
      {ticksThatFit(ticks, plotHeight, labelHeight).map((tick) => {
        const y = inset + (1 - tick.fraction) * plotHeight;
        return (
          <View key={tick.label}>
            <View
              style={[styles.line, { top: y, left: gutter }]}
              testID={`${testID}-line-${tick.label}`}
            />
            <View style={[styles.label, { top: y - labelHeight / 2 }]}>
              <Text textStyle="label.sm" color="secondary" tabular>
                {tick.label}
              </Text>
            </View>
          </View>
        );
      })}
    </View>
  );
}
