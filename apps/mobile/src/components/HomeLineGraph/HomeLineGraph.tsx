import type { HomeLineWords } from "@flump/copy/homeLines";
import type { HomeCardLine } from "@flump/finance-engine/home-cards";
import { useMemo, useState } from "react";
import { View } from "react-native";
import Svg, { Circle, Line, Polyline } from "react-native-svg";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useTextScale } from "../../theme/useTextScale";
import { TONE_INK } from "../IconTile/IconTile.styles";
import type { IconTileTone } from "../IconTile/IconTile.styles";
import { Text } from "../Text/Text";
import {
  createStyles,
  DOT_RADIUS,
  DOTS,
  INSET,
  monthsThatFit,
  plotHeight,
  RULE_OPACITY,
  STROKE,
  TICK,
} from "./HomeLineGraph.styles";

export interface HomeLineGraphProps {
  line: Pick<HomeCardLine, "recorded" | "estimate" | "checkedIn">;
  words: Pick<HomeLineWords, "summary" | "axis" | "ends">;
  tone: IconTileTone;
  testID: string;
}

function Month({ children }: { children: string }) {
  return (
    <Text textStyle="label.sm" color="secondary" tabular>
      {children}
    </Text>
  );
}

export function HomeLineGraph({ line, words, tone, testID }: HomeLineGraphProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const textScale = useTextScale();
  const [width, setWidth] = useState(0);
  const ink = theme.colors[TONE_INK[tone]];
  const height = plotHeight(width);
  const { axis, ends, summary } = words;
  const now = line.recorded.at(-1);
  const nowAt = now?.x ?? 0;
  const fits = monthsThatFit(theme, axis, { width, nowAt, textScale });
  const xAt = (x: number) => INSET + x * width;
  const yAt = (y: number) => INSET + (1 - y) * height;
  const axisY = INSET + height + theme.spacing["2"];
  const path = (points: HomeCardLine["recorded"]) =>
    points.map((p) => `${xAt(p.x)},${yAt(p.y)}`).join(" ");
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={summary}
      style={styles.panel}
      testID={testID}
    >
      <View style={[styles.tint, { backgroundColor: ink }]} />
      <View
        accessibilityElementsHidden
        importantForAccessibility="no-hide-descendants"
        onLayout={(event) => setWidth(event.nativeEvent.layout.width)}
        testID={`${testID}-drawing`}
      >
        <Svg
          width={width + INSET * 2}
          height={axisY + TICK}
          style={styles.plot}
          testID={`${testID}-plot`}
        >
          {line.estimate ? (
            <Polyline
              testID={`${testID}-estimate`}
              points={path(line.estimate)}
              fill="none"
              stroke={ink}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeDasharray={DOTS}
            />
          ) : null}
          {line.recorded.length > 1 ? (
            <Polyline
              testID={`${testID}-recorded`}
              points={path(line.recorded)}
              fill="none"
              stroke={ink}
              strokeWidth={STROKE}
              strokeLinecap="round"
              strokeLinejoin="round"
            />
          ) : null}
          {now ? (
            <Circle
              testID={`${testID}-now`}
              cx={xAt(now.x)}
              cy={yAt(now.y)}
              r={DOT_RADIUS}
              fill={line.checkedIn ? ink : theme.colors["surface.card"]}
              stroke={ink}
              strokeWidth={STROKE}
            />
          ) : null}
          <Line
            x1={xAt(0)}
            x2={xAt(1)}
            y1={axisY}
            y2={axisY}
            stroke={ink}
            strokeOpacity={RULE_OPACITY.line}
          />
          {[...new Set([0, nowAt, 1])].map((x) => (
            <Line
              key={x}
              x1={xAt(x)}
              x2={xAt(x)}
              y1={axisY}
              y2={axisY + TICK}
              stroke={ink}
              strokeOpacity={RULE_OPACITY.tick}
            />
          ))}
        </Svg>
        <View style={styles.row}>
          <Text textStyle="label.sm" tabular>
            {ends.first}
          </Text>
          <Text textStyle="label.sm" tabular>
            {ends.last}
          </Text>
        </View>
        <View style={styles.row}>
          <Month>{fits.start && axis.start ? axis.start : ""}</Month>
          {fits.nowLeft === null ? null : (
            <View style={[styles.now, { left: fits.nowLeft }]}>
              <Month>{axis.now}</Month>
            </View>
          )}
          <Month>{axis.end ?? ""}</Month>
        </View>
      </View>
    </View>
  );
}
