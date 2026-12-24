import { SHOW_DATA } from "@flump/copy/accounts";
import { selectChartScale } from "@flump/finance-engine/accounts";
import {
  potChartRows,
  potChartSummary,
  potChartYearFigure,
  RETIREMENT_POT_CHART_COPY,
} from "@flump/finance-engine/retirement";
import type {
  RetirementAccumulationPoint,
  RetirementGrowthCase,
} from "@flump/finance-engine/retirement";
import { useMemo } from "react";
import { View } from "react-native";
import { retirementPounds } from "../../features/retirement/useRetirementData";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { ChartFigure } from "../ChartFigure/ChartFigure";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import { Text } from "../Text/Text";
import { createStyles } from "./RetirementPotChart.styles";

export interface RetirementPotChartProps {
  /** The engine's pot by age for the what-if (`RetirementPlanResult.accumulation`). */
  points: ReadonlyArray<RetirementAccumulationPoint>;
  growthCase: RetirementGrowthCase;
  /** Defaults to "retirement-pot-chart". */
  testID?: string;
}

/** A year's figure as web shows it: today's exact, every later year a rounded estimate. */
const figure = (n: number, yearIndex: number) => potChartYearFigure(n, yearIndex, retirementPounds);

/**
 * "Pot each year", as web's `RetirementPotChart` (E12 S21) on a phone: one series, the estimated
 * pot by age for the chosen growth case, drawn from the engine's fractions, with web's summary
 * sentence and the last figure by the end; then "Show data" with each age's estimated pot, paid in
 * and growth. Web's stacked "Paid in" and "Growth" areas and tooltip are left out: the two
 * series stay in the data. Today's row is exact and every later year a rounded estimate, as web's.
 */
export function RetirementPotChart({
  points,
  growthCase,
  testID = "retirement-pot-chart",
}: RetirementPotChartProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const rows = useMemo(() => potChartRows(points, growthCase), [points, growthCase]);
  const { fractions, ticks } = useMemo(
    () =>
      selectChartScale(
        rows.map((r) => r.pot),
        { fromZero: true },
      ),
    [rows],
  );
  const first = rows[0];
  const last = rows.at(-1);
  const copy = RETIREMENT_POT_CHART_COPY;
  const summary = potChartSummary(rows, retirementPounds);
  // Web shows the title and its one line over the chart; the figure below reads both out, so here
  // they are hidden from a screen reader rather than heard twice.
  const seenOnly = {
    accessibilityElementsHidden: true,
    importantForAccessibility: "no-hide-descendants" as const,
  };
  return (
    <View style={styles.base} testID={testID}>
      <View style={styles.heading} {...seenOnly}>
        <Text textStyle="heading.sm">{copy.title}</Text>
        <Text textStyle="body.sm" color="secondary" tabular>
          {summary}
        </Text>
      </View>
      <ChartFigure
        points={fractions.map((fraction) => ({ fraction, carried: false }))}
        ticks={ticks}
        ends={
          first && last
            ? [`${copy.ageColumn} ${first.age}`, `${copy.ageColumn} ${last.age}`]
            : undefined
        }
        forecast
        title={copy.title}
        summary={summary}
        endLabel={last ? figure(last.pot, last.yearIndex) : undefined}
        testID={`${testID}-figure`}
      />
      <CollapsibleDrawer
        label={SHOW_DATA.show}
        openLabel={SHOW_DATA.hide}
        testID={`${testID}-data`}
      >
        <View style={styles.data} testID={`${testID}-table`}>
          <Text textStyle="label.md" color="secondary">
            {copy.caption}
          </Text>
          {rows.map((row) => (
            <DataList
              key={row.age}
              caption={`${copy.ageColumn} ${row.age}`}
              rows={[
                { id: "pot", label: copy.potColumn, figure: figure(row.pot, row.yearIndex) },
                { id: "paid-in", label: copy.paidIn, figure: figure(row.paidIn, row.yearIndex) },
                { id: "growth", label: copy.growth, figure: figure(row.growth, row.yearIndex) },
              ]}
              testID={`${testID}-age-${row.age}`}
            />
          ))}
        </View>
      </CollapsibleDrawer>
    </View>
  );
}
