import { pounds } from "@flump/copy/accounts";
import { wholeAmountsFit, yearBarAmounts, yearBarNote } from "@flump/copy/yourYear";
import { selectZeroBars } from "@flump/finance-engine/net-worth";
import type { YearSummary } from "@flump/finance-engine/net-worth";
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
  MAX_YEAR_LABELS,
  VALUE_ROOM,
} from "./YearBars.styles";

export interface YearBarsProps {
  /** Oldest first, and drawn in that order. */
  years: ReadonlyArray<Pick<YearSummary, "year" | "month" | "netWorth" | "isCurrent">>;
  /** Names the chart for a screen reader ("Net worth by year"). */
  title: string;
  /** The chart's text alternative, read after the title. */
  summary: string;
  testID?: string;
}

/**
 * Net worth in the last month recorded each year, side by side, as web's `YearBars`. Every bar starts at
 * zero (UX C6), so one below it hangs from the zero line in the same colour: no year is graded. The
 * amounts are written out, shortened where a bar's slot is narrow, so there is no scale to read. One
 * image to a screen reader; the figures are in the page's "Show data" list.
 */
export function YearBars({ years, title, summary, testID = "year-bars" }: YearBarsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const textScale = useTextScale();
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const { zero, bars } = useMemo(() => selectZeroBars(years.map((y) => y.netWorth)), [years]);
  const slot = years.length > 0 ? width / years.length : 0;
  const barWidth = Math.min(slot * (1 - BAR_GAP_SHARE), MAX_BAR_WIDTH);
  const zeroY = (1 - zero) * BARS_HEIGHT;
  // Every year is named with its amount above its bar while each slot holds one at the phone's text
  // size; if not, only the first and last are, with their amounts under them, clear of the bars.
  const amounts =
    years.length <= MAX_YEAR_LABELS
      ? yearBarAmounts(
          years.map((y) => y.netWorth),
          slot / textScale,
        )
      : null;
  const few = amounts !== null;
  const labelled = few ? years : years.filter((_, i) => i === 0 || i === years.length - 1);
  // The two ends' whole amounts are side by side only while each half holds one; until the width is
  // known they are drawn that way.
  const stacked =
    !few &&
    width > 0 &&
    !wholeAmountsFit(
      labelled.map((y) => y.netWorth),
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
          { marginTop: room, marginBottom: years.some((y) => y.netWorth < 0) ? room : 0 },
        ]}
        onLayout={onLayout}
        testID={`${testID}-figure`}
      >
        {width > 0 ? (
          <>
            <Svg width={width} height={BARS_HEIGHT}>
              {bars.map((bar, i) => (
                <Rect
                  key={years[i]?.year}
                  testID={`${testID}-bar-${years[i]?.year}`}
                  x={i * slot + (slot - barWidth) / 2}
                  y={(1 - bar.top) * BARS_HEIGHT}
                  width={barWidth}
                  height={(bar.top - bar.bottom) * BARS_HEIGHT}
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
              ? years.map((year, i) => {
                  const bar = bars[i];
                  return bar ? (
                    <View
                      key={year.year}
                      style={[
                        styles.value,
                        { left: i * slot, width: slot },
                        year.netWorth < 0
                          ? { top: (1 - bar.bottom) * BARS_HEIGHT }
                          : { bottom: bar.top * BARS_HEIGHT },
                      ]}
                    >
                      <Text
                        textStyle="label.md"
                        tabular
                        style={styles.centred}
                        testID={`${testID}-value-${year.year}`}
                      >
                        {amounts?.[i]}
                      </Text>
                    </View>
                  ) : null;
                })
              : null}
          </>
        ) : null}
      </View>
      <View
        style={few ? styles.years : stacked ? styles.endsStacked : styles.ends}
        testID={`${testID}-labels`}
      >
        {labelled.map((y, i) => {
          const note = yearBarNote(y);
          const align = few ? styles.centred : i > 0 ? styles.right : undefined;
          return (
            <View key={y.year} style={few ? styles.year : stacked ? undefined : styles.end}>
              <Text
                textStyle="body.sm"
                color="secondary"
                tabular
                style={align}
                testID={`${testID}-year-${y.year}`}
              >
                {String(y.year)}
              </Text>
              {note ? (
                <Text textStyle="body.sm" color="secondary" style={align}>
                  {note}
                </Text>
              ) : null}
              {few ? null : (
                <Text
                  textStyle="label.md"
                  tabular
                  style={align}
                  testID={`${testID}-value-${y.year}`}
                >
                  {pounds(y.netWorth)}
                </Text>
              )}
            </View>
          );
        })}
      </View>
    </View>
  );
}
