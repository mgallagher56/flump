import { barLine, missedLine, readoutLine, todayLine, trendIntro } from "@flump/copy/home";
import { HIDE_AMOUNTS } from "@flump/copy/settings";
import { TREND_MAX_GAP_DOTS } from "@flump/finance-engine/net-worth";
import type { NetWorthTrend, NetWorthTrendBar } from "@flump/finance-engine/net-worth";
import { useLayoutEffect, useMemo, useRef, useState } from "react";
import type { ComponentRef } from "react";
import { useWindowDimensions, View } from "react-native";
import type { GestureResponderEvent, LayoutChangeEvent } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DrawIn } from "../DrawIn/DrawIn";
import { Pressable } from "../Pressable/Pressable";
import { Text } from "../Text/Text";
import {
  createStyles,
  MARK_OPACITY,
  readoutFitScale,
  spreadWidth,
  TREND_VIEW as V,
  trendInk,
  xFor,
} from "./NetWorthTrendBars.styles";

export interface NetWorthTrendBarsProps {
  /** From `selectNetWorthTrend`: the bars and their geometry. Draw nothing when it is null. */
  trend: NetWorthTrend;
  /**
   * Opt-in: the plot takes its box's width, its height in the drawing's proportion up to
   * `TREND_FILL_MAX_HEIGHT` (beside the hero's figure on a wide page). Off, it stays 76 points high
   * and the bars spread over the box's width.
   */
  fill?: boolean;
  /** The bars' name: they rise the first time they are seen on a visit (STYLE-GUIDE 11.1). */
  drawOnce?: string;
  /** Defaults to "net-worth-trend". */
  testID?: string;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

/** Holds the readout's line, with `fill`, until a bar is tapped. */
const NO_BREAK_SPACE = "\u00a0";

/** Where amounts are hidden (E12 S18): every bar at the engine's level height, 60% of the plot. */
const HIDDEN_LEVEL = 60;

/**
 * Each bar's share of the drawing's width, in drawing units: halfway to the next bar either side,
 * so a missed month's dots belong to the bars around them (web's hit areas).
 */
export function hitBounds(
  slots: ReadonlyArray<NetWorthTrendBar | null>,
  width: number = V.width,
): Array<{ month: string; left: number; right: number }> {
  const half = slots.length === 1 ? 20 : (width - 36) / (slots.length - 1) / 2;
  const centres = slots.flatMap((bar, i) =>
    bar === null ? [] : [{ month: bar.month, cx: xFor(i, slots.length, width) }],
  );
  if (centres.length === 1 && centres[0]) {
    // One bar alone takes the whole width.
    return [{ month: centres[0].month, left: 0, right: width }];
  }
  return centres.map(({ month, cx }, i) => {
    const prev = centres[i - 1];
    const next = centres[i + 1];
    return {
      month,
      left: round2(prev ? (prev.cx + cx) / 2 : cx - half),
      right: round2(next ? (cx + next.cx) / 2 : cx + half),
    };
  });
}

/**
 * What a screen reader hears for the bars: web's visually hidden list, read in order. The
 * check-ins are counted and read; today's figure follows only when this month has no check-in.
 */
function trendSummary(trend: NetWorthTrend): string {
  const lines = trend.bars.flatMap((bar) =>
    bar.isToday ? [] : [...(bar.missedBefore ? [missedLine(bar.missedBefore)] : []), barLine(bar)],
  );
  if (trend.today) {
    lines.push(todayLine(trend.today.netWorth));
  }
  return `${trendIntro(trend.recordedCount)} ${lines.join(". ")}.`;
}

/**
 * The Home hero's trend bars (A3, G7, G8), as web's `NetWorthTrendBars`: rounded solid bars, the
 * latest in the hero figure's ink and the earlier ones at 60% of the hero's ink. When every month
 * shown is above zero the heights are the engine's fitted ones (a 30% floor to the top, or level
 * at 60%); when any month is zero or below, bars run from a drawn zero line on one uncropped scale.
 * Each missed month is one quiet dot on the baseline, three at most per break. No colour or arrow
 * for a fall. The drawing is hidden from screen readers, which hear the same months as one list.
 * Where amounts are hidden (E12 S18) every bar is drawn level and the summary says "Hidden".
 *
 * A tap on a bar names its month and figure on a line under the bars (in flow, so it wraps and
 * grows with the person's text size rather than spilling out of the hero) and lifts the bar to
 * full ink, as web's
 * readout (C8; Marc, 10 Dec 2026: history stays on the link under the hero). The whole drawing is
 * one touch, at least 48 points each way, and the tap picks the bar whose share of the width it
 * lands in, each bar's share reaching halfway to its neighbours. Tapping the same bar again clears
 * it. Screen readers already hear every month in the summary, so the touch is no stop for them.
 *
 * With `fill` (beside the hero's figure on a wide page) the drawing scales up with its box: the
 * viewBox keeps its proportion and each bar's share is taken of the measured width, so the hit
 * areas scale with the bars. The readout's line is kept there before any tap and holds one line,
 * shrinking to fit, so a tap never changes the drawing's height (`trendFillHeight` is that height).
 */
export function NetWorthTrendBars({
  trend,
  fill = false,
  drawOnce,
  testID = "net-worth-trend",
}: NetWorthTrendBarsProps) {
  const theme = useTheme();
  const { fontScale } = useWindowDimensions();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const ink = trendInk(theme);
  const hidden = useAmountsHidden();
  const [active, setActive] = useState<string | null>(null);
  const [plotWidth, setPlotWidth] = useState(0);
  const plot = useRef<ComponentRef<typeof View>>(null);
  useLayoutEffect(() => {
    setPlotWidth(plot.current?.getBoundingClientRect?.().width ?? 0);
  }, []);
  const viewWidth = fill ? V.width : spreadWidth(plotWidth);
  const slots: Array<NetWorthTrendBar | null> = trend.bars.flatMap((bar) => [
    ...Array.from<null>({
      length: bar.missedBefore ? Math.min(bar.missedBefore.count, TREND_MAX_GAP_DOTS) : 0,
    }).fill(null),
    bar,
  ]);
  const plotHeight = V.base - V.top;
  // Hidden: the fitted scale with every bar at one height, so no bar tells one month from another.
  const fitted = hidden || trend.scale === "fitted";
  const zeroY = fitted ? V.base + 2 : round2(V.top + (trend.zeroLine / 100) * plotHeight);
  const dotY = fitted ? V.base - 2 : zeroY;
  const bounds = hitBounds(slots, viewWidth);
  const activeBar = trend.bars.find((bar) => bar.month === active) ?? null;
  const onPress = (event: GestureResponderEvent) => {
    if (plotWidth <= 0) {
      return;
    }
    const x = (event.nativeEvent.locationX / plotWidth) * viewWidth;
    const hit = bounds.find((b) => x >= b.left && x < b.right) ?? null;
    if (hit) {
      setActive((current) => (current === hit.month ? null : hit.month));
    }
  };
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={hidden ? HIDE_AMOUNTS.spoken : trendSummary(trend)}
      testID={testID}
      style={fill ? styles.rootFill : styles.root}
    >
      <View
        ref={plot}
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(event: LayoutChangeEvent) => setPlotWidth(event.nativeEvent.layout.width)}
        style={fill ? styles.plotFill : styles.plot}
        testID={`${testID}-drawing`}
      >
        <Pressable
          accessible={false}
          onPress={onPress}
          style={styles.touch}
          testID={`${testID}-touch`}
        >
          {/* The touch is always the Pressable's, so locationX is measured from its left edge (on
            iOS a touch on an svg shape would otherwise be measured from that shape). */}
          <View pointerEvents="none" style={styles.touch}>
            {/* Bars above zero stand on the baseline and rise from it; with a zero line some may
              hang below it, so those draw from the left. */}
            <DrawIn once={drawOnce} from={fitted ? "bottom" : "left"} testID={`${testID}-draw`}>
              <Svg
                width="100%"
                height="100%"
                viewBox={`0 0 ${viewWidth} ${V.height}`}
                testID={`${testID}-plot`}
              >
                <Line
                  testID={`${testID}-zero`}
                  x1={0}
                  x2={viewWidth}
                  y1={zeroY}
                  y2={zeroY}
                  stroke={ink.earlier}
                  strokeOpacity={MARK_OPACITY}
                  strokeWidth={V.zeroStroke}
                />
                {slots.map((bar, i) => {
                  const cx = xFor(i, slots.length, viewWidth);
                  if (bar === null) {
                    return (
                      <Circle
                        key={`gap-${i}`}
                        testID={`${testID}-gap-${i}`}
                        cx={cx}
                        cy={dotY}
                        r={V.gapDotRadius}
                        fill={ink.earlier}
                        fillOpacity={MARK_OPACITY}
                      />
                    );
                  }
                  const percent = hidden ? HIDDEN_LEVEL : fitted ? bar.fittedHeight : bar.height;
                  const h = round2((percent / 100) * plotHeight);
                  if (h === 0) {
                    return null;
                  }
                  const y = fitted
                    ? round2(V.base - h)
                    : round2(V.top + (bar.top / 100) * plotHeight);
                  return (
                    <Rect
                      key={bar.month}
                      testID={`${testID}-bar-${bar.month}`}
                      x={round2(cx - V.barWidth / 2)}
                      y={y}
                      width={V.barWidth}
                      height={h}
                      rx={V.barRadius}
                      fill={bar.latest ? ink.latest : ink.earlier}
                      fillOpacity={bar.latest || bar.month === active ? 1 : MARK_OPACITY}
                    />
                  );
                })}
              </Svg>
            </DrawIn>
          </View>
        </Pressable>
      </View>
      {fill ? (
        // Kept before and after a tap, one line high, so the box around the bars never changes
        // height: a no-break space holds the line until a bar is tapped.
        <Text
          color="onHero"
          style={styles.readoutFill}
          tabular
          lineClamp={1}
          adjustsFontSizeToFit
          minimumFontScale={readoutFitScale(theme, fontScale)}
          testID={activeBar ? `${testID}-readout` : `${testID}-readout-kept`}
          textStyle="label.sm"
        >
          {activeBar ? readoutLine(activeBar, hidden) : NO_BREAK_SPACE}
        </Text>
      ) : activeBar ? (
        <Text
          color="onHero"
          style={styles.readout}
          tabular
          testID={`${testID}-readout`}
          textStyle="label.sm"
        >
          {readoutLine(activeBar, hidden)}
        </Text>
      ) : null}
    </View>
  );
}
