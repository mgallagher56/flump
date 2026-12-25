import {
  HOME_CHART_MONTHS,
  HOME_CHART_SOURCES,
  HOME_CHART_VIEWS,
  HOME_CHART_WIDTHS,
} from "@flump/api-contract";
import type { HomeChart, HomeChartSource } from "@flump/api-contract";
import {
  HOME_CHART_SOURCE_NAMES,
  HOME_CHART_VIEW_NAMES,
  HOME_CHART_WIDTH_NAMES,
  HOME_CHARTS,
  homeChartPartName,
  homeChartSpan,
} from "@flump/copy/homeCharts";
import { isPartCounted, selectHomeChart, togglePart } from "@flump/finance-engine/home-charts";
import type { HomeChartData, HomeChartPart } from "@flump/finance-engine/home-charts";
import { homeChartPartTone } from "@repo/ui/home-charts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { HOME_CHART_ICONS } from "../HomeChartCard/homeChartIcons";
import { ToneSwatch } from "../HomeChartDrawing/HomeChartDrawing";
import { HomeChartFigure } from "../HomeChartFigure/HomeChartFigure";
import { IconTile } from "../IconTile/IconTile";
import { Money } from "../Money/Money";
import { OptionList } from "../OptionList/OptionList";
import { Text } from "../Text/Text";
import { TickBox } from "../TickBox/TickBox";
import { createStyles } from "./ChartEditor.styles";

export interface ChartEditorProps {
  /** The chart as chosen so far. The caller keeps it, and saves it. */
  chart: HomeChart;
  data: HomeChartData;
  /** The page is wide enough for two charts side by side, so a chart's width can be seen. */
  offersWidth: boolean;
  onEdit: (chart: HomeChart) => void;
}

const options = <V extends string>(values: ReadonlyArray<V>, names: Readonly<Record<V, string>>) =>
  values.map((value) => ({ value, label: names[value] }));

/** What one chart shows and counts, with a preview drawn from the person's own figures. */
export function ChartEditor({ chart, data, offersWidth, onEdit }: ChartEditorProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const largeText = useLargeText();
  const [single, setSingle] = useState(() =>
    chart.leftOut.some((key) => data.accounts.some(({ id }) => id === key)),
  );
  const figures = useMemo(() => selectHomeChart(chart, data), [chart, data]);
  const { parts } = figures;
  const sources: ReadonlyArray<HomeChartSource> = HOME_CHART_SOURCES[chart.type];
  const spans = HOME_CHART_MONTHS[chart.type];
  const hasSingle = parts.some(({ within }) => within && within.length > 0);
  const edit = (change: Partial<HomeChart>) => onEdit({ ...chart, ...change });

  const partItem = (part: HomeChartPart, nested: boolean) => {
    const within = part.within ?? [];
    const counted = within.filter((account) => isPartCounted(account, chart.leftOut)).length;
    const checked = isPartCounted(part, chart.leftOut);
    return (
      <View key={part.key} style={nested ? styles.nested : null}>
        <View style={[styles.part, largeText ? styles.partLarge : null]}>
          {part.amount === null || nested ? null : (
            <ToneSwatch tone={homeChartPartTone(chart.source, part)} />
          )}
          <View style={styles.choice}>
            <TickBox
              label={homeChartPartName(chart.type, chart.source, part)}
              checked={checked}
              mixed={checked && within.length > 0 && counted < within.length}
              testID={`chart-part-${part.key}`}
              onChange={() => edit({ leftOut: togglePart(parts, chart.leftOut, part.key) })}
            />
          </View>
          {part.amount === null ? null : <Money value={part.amount} size="sm" />}
        </View>
        {single ? within.map((account) => partItem(account, true)) : null}
      </View>
    );
  };

  return (
    <View style={styles.base} testID="chart-editor">
      <Text color="secondary">{HOME_CHARTS.previewNote}</Text>
      <Card grain="none" padding="sm" style={styles.preview}>
        <IconTile {...HOME_CHART_ICONS[chart.type]} growWithText={false} />
        <HomeChartFigure chart={chart} figures={figures} testID="chart-editor-preview" />
      </Card>
      {sources.length > 1 ? (
        <OptionList
          label={HOME_CHARTS.shows}
          variant="segmented"
          options={options(sources, HOME_CHART_SOURCE_NAMES)}
          value={sources.find((source) => source === chart.source) ?? null}
          testID="chart-editor-source"
          onChange={(source) => edit({ source, leftOut: [] })}
        />
      ) : null}
      {parts.length > 0 ? (
        <View style={styles.parts}>
          <Text accessibilityRole="header" textStyle="label.md">
            {HOME_CHARTS.counts}
          </Text>
          {parts.map((part) => partItem(part, false))}
          {hasSingle ? (
            <Button
              label={single ? HOME_CHARTS.groupsOnly : HOME_CHARTS.singleAccounts}
              variant="link"
              size="sm"
              style={styles.single}
              testID="chart-editor-single"
              onPress={() => setSingle(!single)}
            />
          ) : null}
        </View>
      ) : null}
      {spans.length > 1 ? (
        <OptionList
          label={
            chart.type === "inAndOut" || chart.type === "datesAhead"
              ? HOME_CHARTS.ahead
              : HOME_CHARTS.back
          }
          variant="segmented"
          options={spans.map((months) => ({ value: `${months}`, label: homeChartSpan(months) }))}
          value={`${chart.months}`}
          testID="chart-editor-months"
          onChange={(months) => edit({ months: Number(months) })}
        />
      ) : null}
      <OptionList
        label={HOME_CHARTS.view}
        variant="segmented"
        options={options(HOME_CHART_VIEWS, HOME_CHART_VIEW_NAMES)}
        value={chart.view}
        testID="chart-editor-view"
        onChange={(view) => edit({ view })}
      />
      {offersWidth ? (
        <OptionList
          label={HOME_CHARTS.width}
          variant="segmented"
          options={options(HOME_CHART_WIDTHS, HOME_CHART_WIDTH_NAMES)}
          value={chart.width}
          testID="chart-editor-width"
          onChange={(width) => edit({ width })}
        />
      ) : null}
    </View>
  );
}
