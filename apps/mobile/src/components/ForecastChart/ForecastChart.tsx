import { selectChartScale } from "@flump/finance-engine/accounts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import Svg, { Circle, Line } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { chartHeight } from "../ChartFigure/ChartFigure.styles";
import { ChartScale, useScaleGutter } from "../ChartScale/ChartScale";
import { Text } from "../Text/Text";
import {
  createStyles,
  INSET,
  MARKER_RADIUS,
  PROJECTION_DASH,
  STROKE,
} from "./ForecastChart.styles";

/** One month: the estimate, and the recorded figure or null for a month with no check-in. */
interface ForecastPoint {
  projected: number;
  recorded: number | null;
}

export interface ForecastChartProps {
  /** Oldest first, evenly spaced; two or more to draw. */
  months: ReadonlyArray<ForecastPoint>;
  /** Names the chart for a screen reader, as web's figure title. */
  title: string;
  /** The chart's text alternative, read after the title. */
  summary: string;
  /** The key's spoken name and its two lines' names ("Lines on the chart", "Recorded", "Estimate"). */
  keyLabels: { label: string; recorded: string; estimate: string };
  testID?: string;
}

/**
 * Recorded net worth against the estimate, as web's `ForecastComparison` chart on a phone:
 * the estimate dashed in its own colour, so it never relies on colour alone, and the
 * recorded figure solid with a marker on each recorded month and a gap where a month has no
 * check-in. Both on one value scale. A screen reader meets one image named by the title and summary,
 * then the key; the figures are in the section's "Show data" list.
 */
export function ForecastChart({
  months,
  title,
  summary,
  keyLabels,
  testID = "forecast-chart",
}: ForecastChartProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const values = months.flatMap((m) =>
    m.recorded === null ? [m.projected] : [m.projected, m.recorded],
  );
  const { fractions, ticks } = selectChartScale(values);
  const heights = new Map(values.map((v, i) => [v, fractions[i] ?? 0.5]));
  const gutter = useScaleGutter(ticks, width);
  const height = chartHeight(width);
  const x = (i: number) =>
    gutter +
    INSET +
    (months.length > 1 ? (i / (months.length - 1)) * (width - gutter - INSET * 2) : 0);
  const y = (v: number) => INSET + (1 - (heights.get(v) ?? 0.5)) * (height - INSET * 2);
  const estimateInk = theme.colors["chart.projection"];
  const recordedInk = theme.colors["chart.primary"];
  return (
    <View style={styles.base} testID={testID}>
      <View
        accessible
        accessibilityRole="image"
        accessibilityLabel={[title, summary].filter(Boolean).join(". ")}
        onLayout={onLayout}
        style={[styles.drawing, { height }]}
        testID={`${testID}-figure`}
      >
        {gutter > 0 && months.length > 1 ? (
          <ChartScale
            ticks={ticks}
            gutter={gutter}
            height={height}
            inset={INSET}
            testID={`${testID}-scale`}
          />
        ) : null}
        {width > 0 && months.length > 1 ? (
          <Svg
            width={width}
            height={height}
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
          >
            {months.slice(1).map((to, i) => (
              <Line
                key={`e${i}`}
                testID={`${testID}-estimate-${i}`}
                x1={x(i)}
                y1={y(months[i]?.projected ?? to.projected)}
                x2={x(i + 1)}
                y2={y(to.projected)}
                stroke={estimateInk}
                strokeWidth={STROKE}
                strokeDasharray={PROJECTION_DASH}
              />
            ))}
            {months.slice(1).map((to, i) => {
              const from = months[i]?.recorded ?? null;
              return from === null || to.recorded === null ? null : (
                <Line
                  key={`r${i}`}
                  testID={`${testID}-recorded-${i}`}
                  x1={x(i)}
                  y1={y(from)}
                  x2={x(i + 1)}
                  y2={y(to.recorded)}
                  stroke={recordedInk}
                  strokeWidth={STROKE}
                  strokeLinecap="round"
                />
              );
            })}
            {months.map((m, i) =>
              m.recorded === null ? null : (
                <Circle
                  key={`m${i}`}
                  testID={`${testID}-marker-${i}`}
                  cx={x(i)}
                  cy={y(m.recorded)}
                  r={MARKER_RADIUS}
                  fill={recordedInk}
                  // Web's 1 point ring in the surface colour, so a marker on the dashed estimate
                  // stays apart from it.
                  stroke={theme.colors["surface.card"]}
                  strokeWidth={1}
                />
              ),
            )}
          </Svg>
        ) : null}
      </View>
      <View
        accessible
        accessibilityLabel={`${keyLabels.label}: ${keyLabels.recorded}, ${keyLabels.estimate}`}
        style={styles.key}
        testID={`${testID}-key`}
      >
        <View style={styles.keyItem}>
          <Svg width={styles.swatch.width} height={styles.swatch.height}>
            <Line
              x1={0}
              y1={styles.swatch.height / 2}
              x2={styles.swatch.width}
              y2={styles.swatch.height / 2}
              stroke={recordedInk}
              strokeWidth={STROKE}
            />
          </Svg>
          <Text textStyle="body.sm" color="secondary">
            {keyLabels.recorded}
          </Text>
        </View>
        <View style={styles.keyItem}>
          <Svg width={styles.swatch.width} height={styles.swatch.height}>
            <Line
              x1={0}
              y1={styles.swatch.height / 2}
              x2={styles.swatch.width}
              y2={styles.swatch.height / 2}
              stroke={estimateInk}
              strokeWidth={STROKE}
              strokeDasharray={PROJECTION_DASH}
            />
          </Svg>
          <Text textStyle="body.sm" color="secondary">
            {keyLabels.estimate}
          </Text>
        </View>
      </View>
    </View>
  );
}
