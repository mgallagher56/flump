import type { HomeChart } from "@flump/api-contract";
import { HOME_CHART_NAMES, HOME_CHARTS, homeChartWords } from "@flump/copy/homeCharts";
import type { HomeChartFigures } from "@flump/finance-engine/home-charts";
import { useMemo } from "react";
import { Platform, View } from "react-native";
import { useAmountsHidden } from "../../theme/hideAmounts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { pressedStyle } from "../Button/Button.styles";
import { Card } from "../Card/Card";
import { HomeChartFigure } from "../HomeChartFigure/HomeChartFigure";
import { Icon } from "../Icon/Icon";
import { IconTile } from "../IconTile/IconTile";
import { Pressable } from "../Pressable/Pressable";
import { createStyles } from "./HomeChartCard.styles";
import { HOME_CHART_ICONS } from "./homeChartIcons";

export interface HomeChartCardProps {
  chart: HomeChart;
  figures: HomeChartFigures;
  /** Opens what can be done with the chart. Left out where nothing can be saved (offline). */
  onOptions?: () => void;
}

/** One chart on Home, with the button that changes, moves or takes it off. */
export function HomeChartCard({ chart, figures, onOptions }: HomeChartCardProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const amountsHidden = useAmountsHidden();
  const { name } = HOME_CHART_NAMES[chart.type];
  const title = amountsHidden ? name : (homeChartWords(chart, figures)?.title ?? name);
  const testID = `home-chart-${chart.id}`;
  return (
    <Card grain="standard" style={styles.card} testID={testID}>
      <View style={styles.top}>
        <IconTile {...HOME_CHART_ICONS[chart.type]} growWithText={false} />
        {onOptions ? (
          <Pressable
            accessibilityLabel={HOME_CHARTS.menu(title)}
            android_ripple={{ color: theme.colors["surface.subtle"] }}
            style={({ pressed }) => [styles.options, pressedStyle(pressed, Platform.OS)]}
            testID={`${testID}-options`}
            onPress={onOptions}
          >
            <Icon name="ellipsis" size="md" color="primary" />
          </Pressable>
        ) : null}
      </View>
      <HomeChartFigure
        chart={chart}
        figures={figures}
        drawOnce={`home-chart-${chart.id}`}
        testID={testID}
      />
    </Card>
  );
}
