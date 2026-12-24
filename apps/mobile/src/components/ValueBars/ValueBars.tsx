import type { BarAmounts } from "@flump/copy/barHistory";
import { selectZeroBars } from "@flump/finance-engine/net-worth";
import { useMemo, useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import Svg, { Line, Rect } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { Text } from "../Text/Text";
import {
  BAR_GAP_SHARE,
  BARS_HEIGHT,
  createStyles,
  ENDS_GAP,
  MAX_BAR_WIDTH,
  MAX_NAMED,
  VALUE_ROOM,
} from "./ValueBars.styles";

interface ValueBar {
  id: string;
  /** Under the bar ("Dec"). */
  label: string;
  /** Under the label ("so far"). */
  note?: string;
  /** Null draws no bar and no amount: there is no figure, which is not zero. */
  value: number | null;
}

export interface ValueBarsProps {
  /** Oldest first, and drawn in that order. */
  bars: ReadonlyArray<ValueBar>;
  /** How the amounts are written, and whether they fit. */
  amounts: BarAmounts;
  /** Names the chart for a screen reader ("Net worth by year"). */
  title: string;
  /** The chart's text alternative, read after the title. */
  summary: string;
  testID?: string;
}

/**
 * Amounts side by side, one bar each, as web's `ValueBars`. Every bar starts at zero (UX C6), so one
 * below it hangs from the zero line in the same colour: none is graded. The amounts are written out,
 * shortened where a bar's slot is narrow, so there is no scale to read. One image to a screen reader;
 * the figures are in the page's "Show data" list.
 */
export function ValueBars({
  bars,
  amounts,
  title,
  summary,
  testID = "value-bars",
}: ValueBarsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const textScale = useTextScale();
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const { zero, bars: heights } = useMemo(
    () => selectZeroBars(bars.map((b) => b.value ?? 0)),
    [bars],
  );
  const slot = bars.length > 0 ? width / bars.length : 0;
  const barWidth = Math.min(slot * (1 - BAR_GAP_SHARE), MAX_BAR_WIDTH);
  const zeroY = (1 - zero) * BARS_HEIGHT;
  // Every bar is named with its amount above its bar while each slot holds one at the phone's text
  // size; if not, only the first and last are, with their amounts under them, clear of the bars.
  const written =
    bars.length <= MAX_NAMED
      ? amounts.fitted(
          bars.map((b) => b.value),
          slot / textScale,
        )
      : null;
  const few = written !== null;
  const labelled = few ? bars : bars.filter((_, i) => i === 0 || i === bars.length - 1);
  // The two ends' whole amounts are side by side only while each half holds one; until the width is
  // known they are drawn that way.
  const stacked =
    !few &&
    width > 0 &&
    !amounts.wholeFits(
      labelled.map((b) => b.value),
      (width - theme.spacing[ENDS_GAP]) / 2 / textScale,
    );
  // The amounts grow with the phone's text size, so the room for them does too.
  const room = few ? VALUE_ROOM * textScale : 0;
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={`${title}. ${summary}`}
      style={styles.base}
      testID={testID}
    >
      <View
        style={[
          styles.drawing,
          { marginTop: room, marginBottom: bars.some((b) => (b.value ?? 0) < 0) ? room : 0 },
        ]}
        onLayout={onLayout}
        testID={`${testID}-figure`}
      >
        {width > 0 ? (
          <>
            <Svg width={width} height={BARS_HEIGHT}>
              {heights.map((height, i) => (
                <Rect
                  key={bars[i]?.id}
                  testID={`${testID}-bar-${bars[i]?.id}`}
                  x={i * slot + (slot - barWidth) / 2}
                  y={(1 - height.top) * BARS_HEIGHT}
                  width={barWidth}
                  height={(height.top - height.bottom) * BARS_HEIGHT}
                  fill={theme.colors["chart.primary"]}
                />
              ))}
              <Line
                testID={`${testID}-zero`}
                x1={0}
                x2={width}
                y1={zeroY}
                y2={zeroY}
                stroke={theme.colors[zero > 0 ? "text.secondary" : "chart.baseline"]}
                strokeWidth={1}
              />
            </Svg>
            {few
              ? bars.map((bar, i) => {
                  const height = heights[i];
                  return height && bar.value !== null ? (
                    <View
                      key={bar.id}
                      style={[
                        styles.value,
                        { left: i * slot, width: slot },
                        bar.value < 0
                          ? { top: (1 - height.bottom) * BARS_HEIGHT }
                          : { bottom: height.top * BARS_HEIGHT },
                      ]}
                    >
                      <Text
                        textStyle="label.md"
                        tabular
                        style={styles.centred}
                        testID={`${testID}-value-${bar.id}`}
                      >
                        {written[i]}
                      </Text>
                    </View>
                  ) : null;
                })
              : null}
          </>
        ) : null}
      </View>
      <View
        style={few ? styles.names : stacked ? styles.endsStacked : styles.ends}
        testID={`${testID}-labels`}
      >
        {labelled.map((bar, i) => {
          const align = few ? styles.centred : i > 0 ? styles.right : undefined;
          return (
            <View key={bar.id} style={few ? styles.name : stacked ? undefined : styles.end}>
              <Text
                textStyle="body.sm"
                color="secondary"
                tabular
                style={align}
                testID={`${testID}-name-${bar.id}`}
              >
                {bar.label}
              </Text>
              {bar.note ? (
                <Text textStyle="body.sm" color="secondary" style={align}>
                  {bar.note}
                </Text>
              ) : null}
              {few ? null : (
                <Text
                  textStyle="label.md"
                  tabular
                  style={align}
                  testID={`${testID}-value-${bar.id}`}
                >
                  {amounts.whole(bar.value)}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
