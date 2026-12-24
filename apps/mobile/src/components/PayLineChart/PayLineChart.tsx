import { PAY_HISTORY, payLineAmounts, payLineSummary, payLineYears } from "@flump/copy/payHistory";
import type { PayHistoryLine } from "@flump/finance-engine/pay";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import {
  AMOUNT_GAP,
  BLEED,
  labelLeft,
  labelsThatFit,
  LINE,
  TICK,
} from "../AccountLineChart/AccountLineChart.styles";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { chartHeight } from "../ChartFigure/ChartFigure.styles";
import { figureSize } from "../ChartScale/ChartScale.styles";
import { Text } from "../Text/Text";
import { createStyles, DOT, INK } from "./PayLineChart.styles";

export interface PayLineChartProps {
  /** The engine's `selectPayHistory(...).line`. */
  line: PayHistoryLine;
  testID?: string;
}

const anchorAt = (x: number) => (x === 0 ? "start" : x === 1 ? "end" : "middle");

/** Web's `PayLineChart`: pay as a stepped line, from the first month with pay to now. */
export function PayLineChart({ line, testID = "pay-line" }: PayLineChartProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const textScale = useTextScale();
  const [width, setWidth] = useState(0);
  const height = chartHeight(width);
  const ink = theme.colors[INK];
  const sizeOf = (text: string) => figureSize(theme, "label.sm", text, textScale);
  const widthOf = ({ text }: { text: string }) => sizeOf(text).width;
  const lineHeight = sizeOf("").height;
  const amounts = labelsThatFit(
    payLineAmounts(line).map((amount) => ({ ...amount, wideOnly: false })),
    width,
    widthOf,
  );
  const years = labelsThatFit(
    payLineYears(line).map((year) => ({ ...year, anchor: anchorAt(year.x) })),
    width,
    widthOf,
  );
  const down = (y: number) => (1 - y) * height;
  const topOf = ({ y, side }: (typeof amounts)[number]) =>
    down(y) + (side === "above" ? -AMOUNT_GAP - lineHeight : AMOUNT_GAP);
  const corners = line.steps.flatMap(({ x, y }, i) => {
    const before = line.steps[i - 1];
    const at = `${x * width},${down(y)}`;
    return before ? [`${x * width},${down(before.y)}`, at] : [at];
  });
  const points = [...corners, `${width},${down(line.steps.at(-1)?.y ?? 0)}`].join(" ");
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${PAY_HISTORY.title}. ${payLineSummary(line)}`}
      testID={testID}
    >
      <View {...SAID_BY_CHART} style={styles.panel} testID={`${testID}-panel`}>
        <View onLayout={({ nativeEvent }) => setWidth(nativeEvent.layout.width)}>
          {width > 0 ? (
            <>
              <View
                style={{
                  height,
                  marginTop: Math.max(DOT, ...amounts.map((a) => -topOf(a))),
                  marginBottom: Math.max(
                    DOT,
                    ...amounts.map((a) => topOf(a) + lineHeight - height),
                  ),
                }}
              >
                <Svg
                  width={width + BLEED * 2}
                  height={height + BLEED * 2}
                  viewBox={`${-BLEED} ${-BLEED} ${width + BLEED * 2} ${height + BLEED * 2}`}
                  style={styles.drawing}
                >
                  <Polyline
                    testID={`${testID}-steps`}
                    points={points}
                    fill="none"
                    stroke={ink}
                    strokeWidth={LINE}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                  {line.steps.slice(1).map(({ month, x, y }) => (
                    <Circle
                      key={month}
                      testID={`${testID}-dot-${month}`}
                      cx={x * width}
                      cy={down(y)}
                      r={DOT}
                      fill={ink}
                    />
                  ))}
                </Svg>
                {amounts.map((amount) => (
                  <View
                    key={amount.x}
                    style={[
                      styles.label,
                      amount.anchor === "end" ? { right: 0 } : { left: 0 },
                      { top: topOf(amount) },
                    ]}
                    testID={`${testID}-amount-${amount.x}`}
                  >
                    <Text
                      textStyle="label.sm"
                      color={amount.now ? "primary" : "secondary"}
                      tabular
                      lineClamp={1}
                    >
                      {amount.text}
                    </Text>
                  </View>
                ))}
              </View>
              <View
                style={[styles.axis, { height: TICK + theme.spacing["1"] + lineHeight }]}
                testID={`${testID}-years`}
              >
                <Svg width={width} height={TICK} opacity={0.5}>
                  <Line x1={0} x2={width} y1={0.5} y2={0.5} stroke={ink} />
                  {years.map(({ x }) => (
                    <Line key={x} x1={x * width} x2={x * width} y1={0} y2={TICK} stroke={ink} />
                  ))}
                </Svg>
                {years.map((year) => (
                  <View
                    key={year.x}
                    style={[
                      styles.label,
                      styles.words,
                      year.anchor === "end"
                        ? { right: 0 }
                        : { left: labelLeft(year, width, widthOf(year)) },
                    ]}
                  >
                    <Text textStyle="label.sm" color="secondary" tabular lineClamp={1}>
                      {year.text}
                    </Text>
                  </View>
                ))}
              </View>
            </>
          ) : null}
        </View>
      </View>
    </View>
  );
}
