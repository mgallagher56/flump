import { TREND_MAX_GAP_DOTS } from "@flump/finance-engine/net-worth";
import type { NetWorthTrend, NetWorthTrendBar } from "@flump/finance-engine/net-worth";
import { useMemo } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Rect } from "react-native-svg";
import { barLine, missedLine, todayLine, trendIntro } from "../../copy/home";
import { useTheme } from "../../theme/ThemeProvider";
import {
  createStyles,
  MARK_OPACITY,
  TREND_VIEW as V,
  trendInk,
  xFor,
} from "./NetWorthTrendBars.styles";

export interface NetWorthTrendBarsProps {
  /** From `selectNetWorthTrend`: the bars and their geometry. Draw nothing when it is null. */
  trend: NetWorthTrend;
  /** Defaults to "net-worth-trend". */
  testID?: string;
}

const round2 = (n: number): number => Math.round(n * 100) / 100;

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
 */
export function NetWorthTrendBars({ trend, testID = "net-worth-trend" }: NetWorthTrendBarsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(), []);
  const ink = trendInk(theme);
  const slots: Array<NetWorthTrendBar | null> = trend.bars.flatMap((bar) => [
    ...Array.from<null>({
      length: bar.missedBefore ? Math.min(bar.missedBefore.count, TREND_MAX_GAP_DOTS) : 0,
    }).fill(null),
    bar,
  ]);
  const plotHeight = V.base - V.top;
  const fitted = trend.scale === "fitted";
  const zeroY = fitted ? V.base + 2 : round2(V.top + (trend.zeroLine / 100) * plotHeight);
  const dotY = fitted ? V.base - 2 : zeroY;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={trendSummary(trend)}
      testID={testID}
      style={styles.root}
    >
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        style={styles.plot}
      >
        <Svg
          width="100%"
          height="100%"
          viewBox={`0 0 ${V.width} ${V.height}`}
          testID={`${testID}-plot`}
        >
          <Line
            testID={`${testID}-zero`}
            x1={0}
            x2={V.width}
            y1={zeroY}
            y2={zeroY}
            stroke={ink.earlier}
            strokeOpacity={MARK_OPACITY}
            strokeWidth={V.zeroStroke}
          />
          {slots.map((bar, i) => {
            const cx = xFor(i, slots.length);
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
            const h = round2(((fitted ? bar.fittedHeight : bar.height) / 100) * plotHeight);
            if (h === 0) {
              return null;
            }
            const y = fitted ? round2(V.base - h) : round2(V.top + (bar.top / 100) * plotHeight);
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
                fillOpacity={bar.latest ? 1 : MARK_OPACITY}
              />
            );
          })}
        </Svg>
      </View>
    </View>
  );
}
