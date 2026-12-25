import type { HomeChart } from "@flump/api-contract";
import { SHOW_DATA } from "@flump/copy/accounts";
import { UNVERIFIED_LEAD } from "@flump/copy/calculators";
import {
  HOME_CHART_EMPTY,
  HOME_CHART_NAMES,
  HOME_CHARTS,
  homeChartWords,
} from "@flump/copy/homeCharts";
import type { HomeChartTable } from "@flump/copy/homeCharts";
import type { HomeChartFigures } from "@flump/finance-engine/home-charts";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import type { DataListProps } from "../DataList/DataList";
import { HomeChartDrawing } from "../HomeChartDrawing/HomeChartDrawing";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles } from "./HomeChartFigure.styles";

export interface HomeChartFigureProps {
  chart: HomeChart;
  figures: HomeChartFigures;
  /** The chart's name: it draws in once per visit. Left out, it is drawn complete. */
  drawOnce?: string;
  testID: string;
}

/** The rows a chart shown as a table has before its button for the rest. */
const TABLE_ROWS = 8;

/** A table of two columns has one figure a row; in a wider one each figure is named. */
const listRows = ({ columns, rows }: HomeChartTable): DataListProps["rows"] =>
  rows.map(({ id, cells }) => {
    const [first, ...figures] = cells;
    const label = first?.text ?? "";
    const named = figures.map(({ text }, i) => ({
      label: columns[i + 1]?.label ?? "",
      figure: text,
    }));
    return named.length === 1
      ? { id, label, figure: named[0]?.figure }
      : { id, label, details: named };
  });

function ChartTable({ table, testID }: { table: HomeChartTable; testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [showsAll, setShowsAll] = useState(false);
  const rows = listRows(table);
  const isLong = rows.length > TABLE_ROWS;
  return (
    <>
      <DataList
        rows={isLong && !showsAll ? rows.slice(0, TABLE_ROWS) : rows}
        testID={`${testID}-table`}
      />
      {isLong ? (
        <Button
          label={showsAll ? HOME_CHARTS.showFewer : HOME_CHARTS.showAll(rows.length)}
          variant="link"
          size="sm"
          style={styles.all}
          testID={`${testID}-all-rows`}
          onPress={() => setShowsAll(!showsAll)}
        />
      ) : null}
    </>
  );
}

/**
 * A chart with its title, note, caution and data, as its card and the editor's preview show it. With
 * amounts hidden nothing is drawn: a chart's shape tells amounts apart as its figures do.
 */
export function HomeChartFigure({ chart, figures, drawOnce, testID }: HomeChartFigureProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amountsHidden = useAmountsHidden();
  const words = amountsHidden ? null : homeChartWords(chart, figures);
  if (!words) {
    return (
      <View style={styles.words} testID={`${testID}-empty`}>
        <Text accessibilityRole="header" textStyle="heading.sm">
          {HOME_CHART_NAMES[chart.type].name}
        </Text>
        <Text textStyle="body.sm" color="secondary">
          {figures.kind === "empty" ? HOME_CHART_EMPTY[figures.need] : HOME_CHARTS.amountsHidden}
        </Text>
      </View>
    );
  }
  const { title, note, foot, badge, table } = words;
  return (
    <View style={styles.base}>
      <View style={styles.words}>
        <Text accessibilityRole="header" textStyle="heading.sm" tabular testID={`${testID}-title`}>
          {title}
        </Text>
        <Text textStyle="body.sm" color="secondary" tabular>
          {note}
        </Text>
      </View>
      {badge === "unverified" ? (
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-unverified`}>
          {UNVERIFIED_LEAD}
        </Text>
      ) : badge === "estimate" ? (
        <StatusBadge label={HOME_CHARTS.estimate} testID={`${testID}-estimate`} />
      ) : null}
      {chart.view === "table" ? (
        <ChartTable table={table} testID={testID} />
      ) : (
        <>
          <View {...SAID_BY_CHART}>
            <HomeChartDrawing figures={figures} drawOnce={drawOnce} testID={`${testID}-drawing`} />
          </View>
          {foot ? (
            <Text textStyle="body.sm" color="secondary" tabular>
              {foot}
            </Text>
          ) : null}
          <CollapsibleDrawer
            label={SHOW_DATA.show}
            openLabel={SHOW_DATA.hide}
            testID={`${testID}-data`}
          >
            <DataList rows={listRows(table)} testID={`${testID}-table`} />
          </CollapsibleDrawer>
        </>
      )}
    </View>
  );
}
