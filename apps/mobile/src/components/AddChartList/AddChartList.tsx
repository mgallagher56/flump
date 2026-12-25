import { newHomeChart } from "@flump/api-contract";
import type { HomeChartType } from "@flump/api-contract";
import {
  HOME_CHART_AREAS,
  HOME_CHART_EMPTY,
  HOME_CHART_NAMES,
  HOME_CHARTS,
} from "@flump/copy/homeCharts";
import { HOME_CHARTS_PLUS_NOTE, PLUS_PROMPT_LINK } from "@flump/copy/plan";
import { isChartClosed, selectHomeChart } from "@flump/finance-engine/home-charts";
import type { HomeChartData, HomeChartFigures } from "@flump/finance-engine/home-charts";
import { homeChartScene } from "@repo/ui/home-charts";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import Svg from "react-native-svg";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { pressedStyle } from "../Button/Button.styles";
import { SAID_BY_CHART } from "../ChartFigure/ChartFigure";
import { HOME_CHART_ICONS } from "../HomeChartCard/homeChartIcons";
import { SceneMarks } from "../HomeChartDrawing/HomeChartDrawing";
import { IconTile } from "../IconTile/IconTile";
import { Pressable } from "../Pressable/Pressable";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { Text } from "../Text/Text";
import { createStyles, PICTURE_HEIGHT } from "./AddChartList.styles";

export interface AddChartListProps {
  data: HomeChartData;
  /** The kinds of chart on Home now. */
  onHome: ReadonlyArray<HomeChartType>;
  /** The kinds this person can add: all of them with Flump Plus, else a default they took off. */
  canAdd: (type: HomeChartType) => boolean;
  /** Home holds as many charts as it can. */
  isFull: boolean;
  /** Adding any chart but a default is part of Flump Plus, which this person does not have. */
  needsPlus: boolean;
  onPick: (type: HomeChartType) => void;
  onOpenPlan: () => void;
}

const PICTURE_WIDTH = 340;
/** Wide enough for the dates to sit along a line. */
const DATES_WIDTH = 700;

/** The person's own figures drawn small, or the chart's stamp while there are none to draw. */
function Picture({ type, figures }: { type: HomeChartType; figures: HomeChartFigures }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amountsHidden = useAmountsHidden();
  const width = type === "datesAhead" ? DATES_WIDTH : PICTURE_WIDTH;
  const scene = useMemo(() => homeChartScene(figures, { width, textScale: 1 }), [figures, width]);
  return (
    <View {...SAID_BY_CHART} style={styles.picture}>
      {scene && scene.height > 0 && !amountsHidden ? (
        <Svg
          width="100%"
          height={PICTURE_HEIGHT}
          viewBox={`-4 -4 ${scene.width + 8} ${scene.height + 8}`}
          testID={`add-chart-${type}-picture`}
        >
          <SceneMarks scene={scene} />
        </Svg>
      ) : (
        <IconTile {...HOME_CHART_ICONS[type]} growWithText={false} />
      )}
    </View>
  );
}

function Kind({
  type,
  data,
  isOnHome,
  onPick,
}: {
  type: HomeChartType;
  data: HomeChartData;
  isOnHome: boolean;
  onPick?: () => void;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const figures = useMemo(() => selectHomeChart(newHomeChart(type, type), data), [type, data]);
  const { name, hint } = HOME_CHART_NAMES[type];
  // Figures the chart leaves out to begin with are there to be counted, so nothing is missing.
  const need = figures.kind === "empty" && figures.need !== "leftOut" ? figures.need : null;
  const line = need ? HOME_CHART_EMPTY[need] : hint;
  const testID = `add-chart-${type}`;
  const spoken = [name, line, isOnHome ? HOME_CHARTS.onHome : null].filter(Boolean).join(". ");
  const inside = (
    <>
      <Picture type={type} figures={figures} />
      <View style={styles.words}>
        <Text textStyle="label.md">{name}</Text>
        <Text textStyle="body.sm" color="secondary">
          {line}
        </Text>
        {isOnHome ? <StatusBadge label={HOME_CHARTS.onHome} icon="circle-check" /> : null}
      </View>
    </>
  );
  return onPick ? (
    <Pressable
      accessibilityLabel={spoken}
      android_ripple={{ color: theme.colors["surface.subtle"] }}
      style={({ pressed }) => [styles.kind, pressedStyle(pressed, Platform.OS)]}
      testID={testID}
      onPress={onPick}
    >
      {inside}
    </Pressable>
  ) : (
    <View
      accessible
      accessibilityLabel={spoken}
      style={[styles.kind, styles.still]}
      testID={testID}
    >
      {inside}
    </View>
  );
}

/** "Add a chart": every kind, drawn from the person's own figures. */
export function AddChartList({
  data,
  onHome,
  canAdd,
  isFull,
  needsPlus,
  onPick,
  onOpenPlan,
}: AddChartListProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const areas = HOME_CHART_AREAS.map(({ name, types }) => ({
    name,
    types: types.filter((type) => !isChartClosed(type, data)),
  })).filter(({ types }) => types.length > 0);
  return (
    <>
      <Text color="secondary">{isFull ? HOME_CHARTS.most : HOME_CHARTS.addHint}</Text>
      {needsPlus ? (
        <View style={styles.words} testID="add-chart-plus">
          <Text>{HOME_CHARTS_PLUS_NOTE}</Text>
          <Button
            label={PLUS_PROMPT_LINK}
            variant="outline"
            size="sm"
            accessibilityRole="link"
            style={styles.plus}
            testID="add-chart-plus-link"
            onPress={onOpenPlan}
          />
        </View>
      ) : null}
      {areas.map(({ name, types }) => (
        <View key={name} style={styles.area}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {name}
          </Text>
          {types.map((type) => (
            <Kind
              key={type}
              type={type}
              data={data}
              isOnHome={onHome.includes(type)}
              onPick={!isFull && canAdd(type) ? () => onPick(type) : undefined}
            />
          ))}
        </View>
      ))}
    </>
  );
}
