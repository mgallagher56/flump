import type { ColorKey } from "@flump/tokens/native";
import { useMemo, useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { DrawIn } from "../DrawIn/DrawIn";
import { Text } from "../Text/Text";
import {
  CHART_INSET,
  chartHeight,
  createStyles,
  DOT_RING,
  FORECAST_DASH,
  POINT_RADIUS,
  STROKE,
} from "./ChartFigure.styles";

/** One month on the line: the engine's height fraction, and whether its figure is carried. */
interface MonthLinePoint {
  /** 0 is the bottom of the plot, 1 the top (`selectChartFractions`). */
  fraction: number;
  /** Not recorded: it has no dot, or an open one as the last month. */
  carried: boolean;
}

export interface ChartFigureProps {
  /** Oldest first, evenly spaced. Two or more to draw a line. */
  points: ReadonlyArray<MonthLinePoint>;
  /** Names the chart for a screen reader, as web's hidden figure title ("Net worth over time"). */
  title: string;
  /** The chart's text alternative, read after the title, as web's figure description. */
  summary: string;
  /** The last point's figure, already formatted ("£232,000"), drawn by the end (web's end label). */
  endLabel?: string;
  /** Every point after the first is an estimate, so the line is dashed (UX C5). */
  forecast?: boolean;
  /** The first and last month ("Sep 25", "Nov 26"), named under the line's two ends. */
  ends?: readonly [string, string];
  /**
   * Grows with its width: a quarter of it, from 120 to 200 points, for a chart in a wide page's
   * column (tablet plan, piece 3). Left out, the phone's 120 whatever the width.
   */
  grow?: boolean;
  /**
   * The chart's name: its line draws in the first time it is seen on a visit (STYLE-GUIDE 11.1). For
   * a chart near the top of its page; left out (a what-if, a chart far down), it is drawn complete.
   */
  drawOnce?: string;
  testID?: string;
}

/** With more months than this the dots halve, so they stay apart (web's `monthDots`). */
const MANY_MONTHS = 24;

interface MonthLineProps {
  points: ReadonlyArray<MonthLinePoint>;
  width: number;
  height: number;
  color: ColorKey;
  dashed?: boolean;
  testID: string;
}

/**
 * The line itself, shared by this chart and `MonthPanels`: one solid line, and one rule for its dots,
 * as web's `MonthLinePlot`. When some month before the last had no check-in, a filled dot marks
 * each that had one; the last month always has a dot, open when its balances are carried or not recorded yet.
 * A dash is for forecasts only.
 */
export function MonthLine({
  points,
  width,
  height,
  color,
  dashed = false,
  testID,
}: MonthLineProps) {
  const theme = useTheme();
  const ink = theme.colors[color];
  const surface = theme.colors["surface.card"];
  const placed = points.map((p, i) => place(i, points.length, p.fraction, width, height));
  const last = placed.at(-1);
  const endCarried = points.at(-1)?.carried === true;
  const marksCheckIns = points.slice(0, -1).some((p) => p.carried);
  const r = points.length > MANY_MONTHS ? POINT_RADIUS / 2 : POINT_RADIUS;
  return (
    <Svg width={width} height={height}>
      {dashed ? (
        // One line, square ended, so the dashes run on evenly however short each year's part is.
        <Polyline
          testID={`${testID}-forecast`}
          points={placed.map((p) => `${p.x},${p.y}`).join(" ")}
          fill="none"
          stroke={ink}
          strokeWidth={STROKE}
          strokeDasharray={FORECAST_DASH}
        />
      ) : (
        placed.slice(1).map((to, i) => {
          const from = placed[i] ?? to;
          return (
            <Line
              key={i}
              testID={`${testID}-segment-${i}`}
              x1={from.x}
              y1={from.y}
              x2={to.x}
              y2={to.y}
              stroke={ink}
              strokeWidth={STROKE}
              strokeLinecap="round"
            />
          );
        })
      )}
      {marksCheckIns
        ? placed
            .slice(0, -1)
            .map((p, i) =>
              points[i]?.carried ? null : (
                <Circle
                  key={i}
                  testID={`${testID}-dot-${i}`}
                  cx={p.x}
                  cy={p.y}
                  r={r}
                  fill={ink}
                  stroke={surface}
                  strokeWidth={r > 2 ? DOT_RING : 0}
                />
              ),
            )
        : null}
      {last ? (
        <Circle
          testID={`${testID}-latest`}
          cx={last.x}
          cy={last.y}
          r={POINT_RADIUS + 1}
          fill={endCarried ? surface : ink}
          stroke={endCarried ? ink : surface}
          strokeWidth={DOT_RING}
        />
      ) : null}
    </Svg>
  );
}

/** Where a point sits in the drawing, in points: geometry from the engine's fractions only. */
function place(index: number, count: number, fraction: number, width: number, height: number) {
  const plotWidth = width - CHART_INSET * 2;
  const plotHeight = height - CHART_INSET * 2;
  const x = CHART_INSET + (count > 1 ? (index / (count - 1)) * plotWidth : plotWidth / 2);
  const y = CHART_INSET + (1 - fraction) * plotHeight;
  return { x, y };
}

/** The first and last month under a line's two ends, for the eye: a chart's months are listed in "Show data". */
export function MonthEnds({ ends }: { ends: readonly [string, string] }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View {...SAID_BY_CHART} style={styles.ends}>
      {ends.map((month, i) => (
        <Text key={i} textStyle="body.sm" color="secondary" tabular>
          {month}
        </Text>
      ))}
    </View>
  );
}

/**
 * For the text beside a drawn chart that the chart's spoken name already carries (its summary, a
 * joint account's sentence): shown on screen, skipped by a screen reader, so it is heard once.
 */
export const SAID_BY_CHART = {
  accessibilityElementsHidden: true,
  importantForAccessibility: "no-hide-descendants",
} as const;

/**
 * A balance or net worth over the months, as web's `MonthLinePlot` without its scale: one solid line
 * between the engine's point heights (`MonthLine` for its dots), the latest month labelled with its
 * figure, the first and last months named under it. In one colour, so a fall has none of its own. A screen reader meets one image named by the title and summary, as web's figure is
 * (`aria-labelledby` its title, `aria-describedby` its summary); the drawing inside is hidden.
 */
export function ChartFigure({
  points,
  title,
  summary,
  endLabel,
  ends,
  forecast = false,
  grow = false,
  drawOnce,
  testID = "month-line-chart",
}: ChartFigureProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const height = chartHeight(width, grow);
  const endsLow = (points.at(-1)?.fraction ?? 0) < 0.5;
  const largeText = useLargeText();
  const figure =
    endLabel && points.length > 1 ? (
      <View
        {...SAID_BY_CHART}
        style={
          largeText ? styles.endLabelBeside : endsLow ? styles.endLabelTop : styles.endLabelBottom
        }
      >
        <Text textStyle="label.md" tabular testID={`${testID}-end-label`}>
          {endLabel}
        </Text>
      </View>
    ) : null;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={[title, summary].filter(Boolean).join(". ")}
      onLayout={onLayout}
      style={styles.root}
      testID={testID}
    >
      {largeText && !endsLow ? figure : null}
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={[styles.drawing, { height }]}
        testID={`${testID}-drawing`}
      >
        {width > 0 && points.length > 1 ? (
          <DrawIn once={drawOnce} from="left" testID={`${testID}-draw`}>
            <MonthLine
              points={points}
              width={width}
              height={height}
              color="chart.primary"
              dashed={forecast}
              testID={testID}
            />
          </DrawIn>
        ) : null}
        {largeText ? null : figure}
      </View>
      {largeText && endsLow ? figure : null}
      {ends && points.length > 1 ? <MonthEnds ends={ends} /> : null}
    </View>
  );
}
