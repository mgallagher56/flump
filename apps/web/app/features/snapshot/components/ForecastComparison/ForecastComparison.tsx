import {
  forecastAddedLaterSentence,
  forecastFlatSentence,
  selectSnapshotForecast,
} from "@flump/finance-engine";
import type {
  AccountDetailInput,
  CheckInAccountInput,
  NetWorthBasis,
  NetWorthLeftOut,
  SnapshotForecastMonth,
} from "@flump/finance-engine";
import {
  CHART_INK,
  ChartFigure,
  ChartLegend,
  FigureWorking,
  FormField,
  Money,
  ProjectionNotice,
  ResultBlock,
  Select,
  Table,
  TBody,
  Td,
  THead,
  Th,
  chartColor,
  controlProps,
  formatMonthTick,
  niceYDomain,
} from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import {
  CartesianGrid,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { monthTicks, yTicks } from "~/components/charts/MonthLinePlot/MonthLinePlot";
import { ChartTooltip } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import {
  chartCursorProps,
  chartGridProps,
  chartLineProps,
  chartXAxisProps,
  chartYAxisProps,
} from "~/features/charts/utils/chartProps";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { formatMonth } from "../../snapshotModel";
import type { MonthKey } from "../../snapshotModel";
import {
  forecastChartWrap,
  forecastFigureRow,
  forecastPicker,
  forecastStack,
  forecastText,
} from "./ForecastComparison.styles";

/** The section's fixed words (E30 v2 V4). Neutral whichever figure is higher (R1). */
export const FORECAST_COPY = {
  chartTitle: "Recorded net worth against the estimate",
  method:
    "The estimate starts from your recorded net worth in the month you pick. Each account then grows or pays down at its saved rate and monthly payment.",
  pastRates: "It uses today's saved rates and payments for past months too.",
  startLabel: "Start month",
  figureLabel: "Difference from the estimate",
  recorded: "Recorded",
  estimate: "Estimate",
  notRecorded: "Not recorded",
  tableCaption: "Recorded net worth and the estimate by month",
  differenceColumn: "Recorded minus estimate",
} as const;

/** "Your recorded net worth was £120 different from the estimate in March 2026." */
export const differenceSentence = (sizeText: string, size: number, monthName: string): string =>
  size === 0
    ? `Your recorded net worth was the same as the estimate in ${monthName}.`
    : `Your recorded net worth was ${sizeText} different from the estimate in ${monthName}.`;

/** The chart summary, two figures: "In March 2026 your recorded net worth was £A and the estimate was £B." */
export const forecastSummary = (monthName: string, recorded: string, estimate: string): string =>
  `In ${monthName} your recorded net worth was ${recorded} and the estimate was ${estimate}.`;

export interface ForecastComparisonProps {
  accounts: ReadonlyArray<CheckInAccountInput>;
  accountDetails: ReadonlyArray<AccountDetailInput>;
  /** The current Europe/London month. */
  currentMonth: MonthKey;
  basis: NetWorthBasis;
  /** What the basis leaves out, for the working's notes. */
  leftOut: ReadonlyArray<NetWorthLeftOut>;
}

const ForecastTable: FC<{
  months: ReadonlyArray<SnapshotForecastMonth>;
  format: (value: number) => string;
}> = ({ months, format }) => (
  <Table caption={FORECAST_COPY.tableCaption}>
    <THead>
      <tr>
        <Th>Month</Th>
        <Th numeric>{FORECAST_COPY.recorded}</Th>
        <Th numeric>{FORECAST_COPY.estimate}</Th>
        <Th numeric>{FORECAST_COPY.differenceColumn}</Th>
      </tr>
    </THead>
    <TBody>
      {months.map((m) => (
        <tr key={m.month}>
          <Th scope="row">{formatMonth(m.month)}</Th>
          <Td numeric>{m.recorded === null ? FORECAST_COPY.notRecorded : format(m.recorded)}</Td>
          <Td numeric>{format(m.projected)}</Td>
          <Td numeric>
            {m.difference === null ? FORECAST_COPY.notRecorded : format(m.difference)}
          </Td>
        </tr>
      ))}
    </TBody>
  </Table>
);

/**
 * Recorded net worth against an estimate from saved account details (E30 v2 V4). Read-time only:
 * the engine works the estimate out from the picked recorded month with today's saved rates and
 * payments, and nothing is stored (plan D10). The figure, the summary and the working all come
 * from one `selectSnapshotForecast` call. Shown on Net worth history behind a closed drawer.
 */
export const ForecastComparison: FC<ForecastComparisonProps> = ({
  accounts,
  accountDetails,
  currentMonth,
  basis,
  leftOut,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const [startMonth, setStartMonth] = useState<MonthKey | null>(null);
  const forecast = useMemo(
    () =>
      selectSnapshotForecast({
        accounts,
        details: accountDetails,
        currentMonth,
        basis,
        leftOut,
        startMonth,
      }),
    [accounts, accountDetails, currentMonth, basis, leftOut, startMonth],
  );
  if (!forecast) {
    return null;
  }
  const { latest, months } = forecast;
  const latestName = formatMonth(latest.month);
  const points = months.map((m) => ({ ...m, label: m.month }));
  const oneYear = new Set(months.map((m) => m.month.slice(0, 4))).size <= 1;
  const ticks = monthTicks(
    months.map((m) => m.month),
    6,
  );
  const yDomain = niceYDomain(
    months.flatMap((m) => (m.recorded === null ? [m.projected] : [m.projected, m.recorded])),
  );

  return (
    <div className={forecastStack()} data-testid="snapshot-forecast" id="snapshot-forecast">
      <p className={forecastText()}>
        {FORECAST_COPY.method} {FORECAST_COPY.pastRates}
      </p>
      <FormField
        className={forecastPicker()}
        id="snapshot-forecast-start"
        label={FORECAST_COPY.startLabel}
      >
        {(field) => (
          <Select
            {...controlProps(field)}
            onChange={(e) => setStartMonth(e.target.value)}
            options={forecast.startMonths.map((m) => ({ value: m, label: formatMonth(m) }))}
            value={forecast.startMonth}
          />
        )}
      </FormField>
      <div className={forecastFigureRow()}>
        <ResultBlock
          figure={
            <span data-figure="netWorth.forecastDifference" id="snapshot-forecast-difference">
              <Money size="inherit" value={latest.size} />
            </span>
          }
          id="snapshot-forecast-result"
          label={FORECAST_COPY.figureLabel}
          labelAddon={
            <FigureWorking id="snapshot-forecast-difference-working" working={latest.working} />
          }
          note={sentencesOf(
            differenceSentence(formatCurrency(latest.size), latest.size, latestName),
            forecastFlatSentence(forecast.accountsFlat),
            forecastAddedLaterSentence(forecast.accountsAddedLater),
          )}
        />
      </div>
      <ChartFigure
        dataTable={<ForecastTable format={(v) => formatCurrency(v)} months={months} />}
        legend={
          <ChartLegend
            items={[
              { id: "recorded", label: FORECAST_COPY.recorded, color: "primary", swatch: "line" },
              {
                id: "estimate",
                label: FORECAST_COPY.estimate,
                color: "projection",
                swatch: "dashed",
              },
            ]}
            label="Lines on the chart"
          />
        }
        pointCount={months.length}
        minPoints={2}
        summary={forecastSummary(
          latestName,
          formatCurrency(latest.recorded),
          formatCurrency(latest.projected),
        )}
        title={FORECAST_COPY.chartTitle}
      >
        <div className={forecastChartWrap()} data-testid="snapshot-forecast-chart">
          <ResponsiveContainer height="100%" width="100%">
            <LineChart data={points} margin={{ top: 16, right: 16, left: 0, bottom: 0 }}>
              <CartesianGrid {...chartGridProps} />
              <XAxis
                dataKey="label"
                {...chartXAxisProps}
                interval={0}
                tickFormatter={(m: string) => formatMonthTick(m, oneYear ? "none" : "2-digit")}
                ticks={ticks}
              />
              <YAxis {...chartYAxisProps} domain={yDomain} interval={0} ticks={yTicks(yDomain)} />
              <Tooltip
                content={
                  <ChartTooltip
                    labelFormatter={(label) => formatMonth(String(label))}
                    swatches={{ projected: "dashed" }}
                  />
                }
                cursor={chartCursorProps}
              />
              {/* Dashed and its own colour, so the estimate never relies on colour alone. */}
              <Line
                {...chartLineProps("projection", { projection: true })}
                dataKey="projected"
                name={FORECAST_COPY.estimate}
                type="linear"
              />
              {/* Solid with a marker on each recorded month; a month with no check-in is a gap. */}
              <Line
                {...chartLineProps("primary")}
                connectNulls={false}
                dataKey="recorded"
                dot={{
                  r: 3,
                  fill: chartColor("primary"),
                  stroke: CHART_INK.surface,
                  strokeWidth: 1,
                }}
                name={FORECAST_COPY.recorded}
                type="linear"
              />
            </LineChart>
          </ResponsiveContainer>
        </div>
      </ChartFigure>
      <ProjectionNotice />
    </div>
  );
};

/** Joins the note's sentences with one space, skipping empty ones. */
const sentencesOf = (...parts: ReadonlyArray<string>): string => parts.filter(Boolean).join(" ");

export default ForecastComparison;
