import { formatMonth, pounds, SHOW_DATA } from "@flump/copy/accounts";
import {
  differenceLabel,
  differenceSentence,
  FORECAST_COPY,
  forecastSummary,
} from "@flump/copy/historyForecast";
import {
  forecastAddedLaterSentence,
  forecastFlatSentence,
  selectSnapshotForecast,
} from "@flump/finance-engine/net-worth";
import type { SnapshotForecastInput } from "@flump/finance-engine/net-worth";
import { useMemo, useState } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import { FigureWorking } from "../FigureWorking/FigureWorking";
import { ForecastChart } from "../ForecastChart/ForecastChart";
import { FormField } from "../FormField/FormField";
import { Money } from "../Money/Money";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { SelectField } from "../SelectField/SelectField";
import { Text } from "../Text/Text";
import { createStyles } from "./ForecastComparison.styles";

export interface ForecastComparisonProps {
  /** The engine's input, all but the start month the person picks here. */
  input: Omit<SnapshotForecastInput, "startMonth">;
  testID?: string;
}

/**
 * Recorded net worth against an estimate from saved rates (E30 v2 V4), as web's
 * `ForecastComparison` on a phone: the method, the start month, the difference with its working
 * and note, the two lines, every month behind "Show data" and the projection notice. The figure,
 * the summary and the working all come from one `selectSnapshotForecast` call; nothing is stored.
 */
export function ForecastComparison({ input, testID = "forecast" }: ForecastComparisonProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const [startMonth, setStartMonth] = useState<string | null>(null);
  const forecast = useMemo(
    () => selectSnapshotForecast({ ...input, startMonth }),
    [input, startMonth],
  );
  if (!forecast) {
    return null;
  }
  const { latest, months } = forecast;
  const latestName = formatMonth(latest.month);
  const note = [
    differenceSentence(pounds(latest.size), latest.difference, latestName),
    forecastFlatSentence(forecast.accountsFlat),
    forecastAddedLaterSentence(forecast.accountsAddedLater),
  ]
    .filter(Boolean)
    .join(" ");
  return (
    <View style={styles.base} testID={testID}>
      <Text>{`${FORECAST_COPY.method} ${FORECAST_COPY.pastRates}`}</Text>
      <FormField label={FORECAST_COPY.startLabel}>
        <SelectField
          label={FORECAST_COPY.startLabel}
          options={forecast.startMonths.map((m) => ({ value: m, label: formatMonth(m) }))}
          value={forecast.startMonth}
          onChange={setStartMonth}
          testID={`${testID}-start`}
        />
      </FormField>
      <View style={styles.result} testID={`${testID}-result`}>
        <FigureWorking working={latest.working} testID={`${testID}-working`}>
          <Text textStyle="label.md" color="secondary">
            {differenceLabel(latest.difference)}
          </Text>
        </FigureWorking>
        <Money value={latest.size} size="kpi" testID={`${testID}-difference`} />
        <Text textStyle="body.sm" color="secondary" testID={`${testID}-note`}>
          {note}
        </Text>
      </View>
      <ForecastChart
        months={months}
        title={FORECAST_COPY.chartTitle}
        summary={forecastSummary(latestName, pounds(latest.recorded), pounds(latest.projected))}
        keyLabels={{
          label: FORECAST_COPY.keyLabel,
          recorded: FORECAST_COPY.recorded,
          estimate: FORECAST_COPY.estimate,
        }}
        testID={`${testID}-chart`}
      />
      <CollapsibleDrawer
        label={SHOW_DATA.show}
        openLabel={SHOW_DATA.hide}
        testID={`${testID}-data`}
      >
        <DataList
          caption={FORECAST_COPY.tableCaption}
          rows={months.map((m) => ({
            id: m.month,
            label: formatMonth(m.month),
            figure: m.recorded === null ? FORECAST_COPY.notRecorded : pounds(m.recorded),
            detail: { label: FORECAST_COPY.estimate, figure: pounds(m.projected) },
            note:
              m.difference === null
                ? null
                : `${FORECAST_COPY.differenceColumn}: ${pounds(m.difference)}`,
          }))}
          testID={`${testID}-months`}
        />
      </CollapsibleDrawer>
      <ProjectionNotice testID={`${testID}-notice`} />
    </View>
  );
}
