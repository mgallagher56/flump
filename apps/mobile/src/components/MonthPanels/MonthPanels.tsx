import { pounds } from "@flump/copy/accounts";
import { monthEnds, panelStart } from "@flump/copy/historyOverTime";
import { selectPanelFractions } from "@flump/finance-engine/net-worth";
import { useMemo, useState } from "react";
import { View } from "react-native";
import type { LayoutChangeEvent } from "react-native";
import type { PanelsChart } from "../../features/accounts/holdingsChart";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { MonthEnds, MonthLine } from "../ChartFigure/ChartFigure";
import { panelHeight } from "../ChartFigure/ChartFigure.styles";
import { Text } from "../Text/Text";
import { createStyles } from "./MonthPanels.styles";

export interface MonthPanelsProps {
  chart: PanelsChart;
  /** Names the chart for a screen reader, as web's hidden figure title ("What you own by month"). */
  title: string;
  /** The chart's text alternative, read after the title, as web's figure description. */
  summary: string;
  testID?: string;
}

/**
 * What you own or owe by month, one small line chart for each group, one under the other, as web's
 * `MonthPanels` on a phone. Groups differ in size by a hundred times, so each has its own scale (the
 * engine's `selectPanelFractions`) and says its latest and first amounts, with its name beside its
 * colour. One image to a screen reader, named by the title, the summary and each group's amounts.
 */
export function MonthPanels({ chart, title, summary, testID = "month-panels" }: MonthPanelsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [width, setWidth] = useState(0);
  const onLayout = (event: LayoutChangeEvent) => setWidth(event.nativeEvent.layout.width);
  const height = panelHeight(width);
  const first = chart.months[0];
  const last = chart.months.at(-1);
  if (!first || !last) {
    return null;
  }
  const ends = monthEnds(first.month, last.month);
  const panels = chart.series.map((s) => {
    const values = chart.months.map((m) => m.values[s.key] ?? 0);
    const fractions = selectPanelFractions(values);
    return {
      ...s,
      latest: pounds(values.at(-1) ?? 0),
      start: panelStart(values[0] ?? 0),
      points: chart.months.map((m, i) => ({ fraction: fractions[i] ?? 0.5, carried: m.carried })),
    };
  });
  return (
    <View
      accessible
      accessibilityRole="image"
      accessibilityLabel={[
        title,
        summary.replace(/\.$/, ""),
        ...panels.map((p) => `${p.name}, ${p.latest} ${p.start}`),
      ].join(". ")}
      onLayout={onLayout}
      style={styles.base}
      testID={testID}
    >
      {panels.map((p) => (
        <View key={p.key} style={styles.panel} testID={`${testID}-${p.key}`}>
          <View style={styles.head}>
            <View style={styles.name}>
              <View style={[styles.swatch, { backgroundColor: theme.colors[p.color] }]} />
              <Text textStyle="label.md">{p.name}</Text>
            </View>
            <View style={styles.amounts}>
              <Text textStyle="numeric.md" tabular>
                {p.latest}
              </Text>
              <Text textStyle="body.sm" color="secondary" tabular>
                {p.start}
              </Text>
            </View>
          </View>
          <View style={[styles.drawing, { height }]}>
            {width > 0 && p.points.length > 1 ? (
              <MonthLine
                points={p.points}
                width={width}
                height={height}
                color={p.color}
                testID={`${testID}-${p.key}`}
              />
            ) : null}
          </View>
          <MonthEnds ends={ends} />
        </View>
      ))}
    </View>
  );
}
