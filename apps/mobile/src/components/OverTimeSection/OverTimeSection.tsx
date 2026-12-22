import { SHOW_DATA } from "@flump/copy/accounts";
import type { FigureWorking as FigureWorkingModel } from "@flump/finance-engine/net-worth";
import { useMemo } from "react";
import { View } from "react-native";
import type { AccountTile } from "../../features/accounts/accountTiles";
import type { StackedChart } from "../../features/accounts/holdingsChart";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import { MonthStackedBars } from "../MonthStackedBars/MonthStackedBars";
import { SectionHeader } from "../SectionHeader/SectionHeader";
import { Text } from "../Text/Text";
import { createStyles } from "./OverTimeSection.styles";

/** One month of the "Show data" list: its caption and a row per group, then its total. */
interface OverTimeMonth {
  month: string;
  /** "November 2026, Recorded". */
  caption: string;
  rows: ReadonlyArray<{ id: string; label: string; figure: string; note?: string }>;
  total: { label: string; figure: string };
}

export interface OverTimeSectionProps {
  title: string;
  description: string;
  tile: AccountTile;
  chart: StackedChart;
  chartTitle: string;
  summary: string;
  keyLabel: string;
  /** The latest total's line ("What you own in November 2026:", "£52,000") and its working. */
  total: { label: string; figure: string; working: FigureWorkingModel } | null;
  /** Read before the months in "Show data" ("What you own by month and group"). */
  tableCaption: string;
  months: ReadonlyArray<OverTimeMonth>;
  testID?: string;
}

/**
 * One of net worth history's over-time sections, as web's `HoldingsOverTimeSection` and
 * `DebtsOverTimeSection` on a phone: the section header, the stacked bars with their summary and
 * key, the latest total on its own line with its working, and every month's figures behind "Show
 * data" (web's table, a list per month here). Saved data only.
 */
export function OverTimeSection({
  title,
  description,
  tile,
  chart,
  chartTitle,
  summary,
  keyLabel,
  total,
  tableCaption,
  months,
  testID = "over-time",
}: OverTimeSectionProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <SectionHeader title={title} description={description} tile={tile} />
      <MonthStackedBars
        chart={chart}
        title={chartTitle}
        summary={summary}
        keyLabel={keyLabel}
        testID={`${testID}-chart`}
      />
      {total ? (
        <FigureWorking working={total.working} testID={`${testID}-total-working`}>
          <View
            accessible
            accessibilityLabel={`${total.label} ${total.figure}`}
            style={styles.totalLine}
            testID={`${testID}-total`}
          >
            <Text>{total.label}</Text>
            <Text tabular textStyle="label.md">
              {total.figure}
            </Text>
          </View>
        </FigureWorking>
      ) : null}
      <CollapsibleDrawer
        label={SHOW_DATA.show}
        openLabel={SHOW_DATA.hide}
        testID={`${testID}-data`}
      >
        <View style={styles.months}>
          <Text textStyle="label.md" color="secondary">
            {tableCaption}
          </Text>
          {months.map((m) => (
            <DataList
              key={m.month}
              caption={m.caption}
              rows={[...m.rows, { id: "total", ...m.total, total: true }]}
              testID={`${testID}-month-${m.month}`}
            />
          ))}
        </View>
      </CollapsibleDrawer>
    </View>
  );
}
