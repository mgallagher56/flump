import {
  atRate,
  estimatedBalanceIn,
  estimateRange,
  FORECAST,
  forecastAssumption,
  forecastChartSummary,
  forecastExplain,
  forecastFigure,
  forecastOutcomeText as outcomeText,
  goalSentence,
  interestAt,
  inYears,
  rateRange,
} from "@flump/copy/savings";
import { nearDataAxis, selectSavingsForecast } from "@flump/finance-engine";
import type {
  SavingsForecastRange,
  SavingsForecastValues as EngineForecastValues,
} from "@flump/finance-engine";
import { formatCurrency, moneyFormat } from "@flump/format";
import {
  CHART_AXIS_DEFAULTS,
  ChartFigure,
  Checkbox,
  CollapsibleDrawer,
  CurrencyInput,
  chartColor,
  controlProps,
  FormField,
  formatAxisCurrency,
  InfoTip,
  pickTicks,
  ResultBlock,
  SimulatorSplitLayout,
  SliderField,
  Table,
  TBody,
  Td,
  THead,
  Th,
  useTableSort,
  xTickAnchor,
} from "@repo/ui";
import { useMemo } from "react";
import type { FC } from "react";
import {
  Area,
  ComposedChart,
  Line,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import type { ChartTooltipProps } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import { chartCursorProps, chartXAxisProps } from "~/features/charts/utils/chartProps";
import {
  SAVINGS_MONTHLY_BANDS,
  SAVINGS_MONTHLY_MAX,
} from "~/features/savings/components/DepositTimeline/DepositTimeline";
import { formatEstimate } from "~/utils/roundEstimate";
import {
  annotationChip,
  annotationText,
  assumption,
  chartWrap,
  checkboxRow,
  forecastContent,
  forecastControls,
  moreOptions,
  outcomeSupport,
  outcomeSupportItem,
} from "./SavingsForecast.styles";

/** Scenario inputs only. Unknown saved values stay null (an empty field), never 0. */
// A type alias (not an interface) so it satisfies useScenarioState's record constraint.
export type SavingsForecastValues = {
  monthly: number | null;
  rate: number | null;
  years: number;
  todaysMoney: boolean;
  goal: number | null;
};

/** InfoTip descriptions the controls name in aria-describedby (owner item 23). */
const TODAYS_MONEY_INFO_ID = "forecast-todays-money-info";
const GOAL_INFO_ID = "forecast-goal-info";

export interface SavingsForecastProps {
  values: SavingsForecastValues;
  onChange: <K extends keyof SavingsForecastValues>(
    key: K,
    value: SavingsForecastValues[K],
  ) => void;
  /** The average of the accounts' saved rates, which the rate opens on; null with none saved. */
  savedRate?: number | null;
  /** Today's total across the saved accounts. */
  startingBalance: number;
  /** Calendar year of "today", for the chart axis. */
  startYear?: number;
}

const pounds = () => moneyFormat(0);

/** Chip geometry for the end label, in SVG units (one unit per CSS pixel). */
const CHIP_HEIGHT = 22;
const CHIP_PADDING = 8;
const CHIP_CHAR_WIDTH = 7;
/** The chip's right edge sits on the end dot's right edge (its radius), just above the dot. */
const CHIP_ANCHOR_X = 5;
const CHIP_ANCHOR_GAP = 9;

/** Whole pounds, en-GB (P8). */
const money = (n: number): string => pounds().format(Math.round(n));

/** The engine's forecast (E12 S12) at the typed monthly amount. */
const runForecast = (values: EngineForecastValues, starting: number) =>
  selectSavingsForecast(values, starting);

/** The y axis and x axis lines, so the chart has its two edges (owner, 20 December 2026). */
const AXIS_LINE = chartXAxisProps.axisLine;

/** The one outcome line, for the zone's announcement. */
export function forecastOutcomeText(
  values: SavingsForecastValues,
  startingBalance: number,
): string {
  return outcomeText(runForecast(values, startingBalance), values.years);
}

interface ForecastRow {
  year: number;
  label: string;
  balance: number;
  /** The range's two ends that year, null with no range. */
  low: number | null;
  high: number | null;
  band: [number, number] | null;
}

/** The first year is what is saved now, so it is not an estimate. */
const rowMoney = (year: number, value: number) =>
  year === 0 ? formatCurrency(value) : formatEstimate(value);

const SWATCHES = { band: "area", balance: "dashed" } as const;

const isForecastRow = (row: unknown): row is ForecastRow =>
  typeof row === "object" && row !== null && "year" in row && "band" in row;

/** A year's figures under the cursor: the line's balance, or the band's two ends. */
const tooltipFigure: ChartTooltipProps["valueFormatter"] = (value, { payload }) => {
  if (!isForecastRow(payload)) {
    return undefined;
  }
  const { year, band } = payload;
  if (value !== null) {
    return rowMoney(year, value);
  }
  if (band === null) {
    return undefined;
  }
  return year === 0 ? rowMoney(year, band[0]) : estimateRange(...band);
};

const BALANCE = { value: (r: ForecastRow) => r.balance, firstDirection: "desc" } as const;

/** The year-by-year balances, in year order until a header sorts them. A schedule: no filter. */
const BalanceByYearTable: FC<{
  rows: ReadonlyArray<ForecastRow>;
  rate: number | null;
  range: SavingsForecastRange | null;
}> = ({ rows, rate, range }) => {
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      year: { value: (r) => Number(r.label) },
      low: { value: (r) => r.low, firstDirection: "desc" },
      balance: BALANCE,
      high: { value: (r) => r.high, firstDirection: "desc" },
    },
  });
  return (
    <Table caption={FORECAST.tableCaption}>
      <THead>
        <tr>
          <Th {...getSortProps("year")}>Year</Th>
          {range ? (
            <Th numeric {...getSortProps("low")}>
              {atRate(range.lowRate)}
            </Th>
          ) : null}
          <Th numeric {...getSortProps("balance")}>
            {range ? atRate(rate ?? 0) : "Estimated balance"}
          </Th>
          {range ? (
            <Th numeric {...getSortProps("high")}>
              {atRate(range.highRate)}
            </Th>
          ) : null}
        </tr>
      </THead>
      <TBody>
        {sortedRows.map((row) => (
          <tr key={row.label}>
            <Td>{row.label}</Td>
            {row.low === null ? null : <Td numeric>{rowMoney(row.year, row.low)}</Td>}
            <Td numeric>{rowMoney(row.year, row.balance)}</Td>
            {row.high === null ? null : <Td numeric>{rowMoney(row.year, row.high)}</Td>}
          </tr>
        ))}
      </TBody>
    </Table>
  );
};

/**
 * How savings could grow (E16 PR 7): monthly amount, rate and years ahead, with today's money and
 * an optional goal behind "Goal and inflation options". One outcome figure and one chart (what you pay in and
 * the interest sit behind "Show data"); no
 * chart when the line would be flat (P10.6). Lives inside the page's ScenarioZone: nothing here
 * is saved.
 */
export const SavingsForecast: FC<SavingsForecastProps> = ({
  values,
  onChange,
  savedRate = null,
  startingBalance,
  startYear = new Date().getFullYear(),
}) => {
  const forecast = useMemo(() => runForecast(values, startingBalance), [values, startingBalance]);
  const result = forecast.projection;

  const { range } = forecast;

  const chartData = useMemo<Array<ForecastRow>>(
    () =>
      result.points.map((p, i) => {
        const low = range?.low.points[i]?.balance ?? null;
        const high = range?.high.points[i]?.balance ?? null;
        return {
          year: p.year,
          label: String(startYear + p.year),
          balance: p.balance,
          low,
          high,
          band: low === null || high === null ? null : [low, high],
        };
      }),
    [range, result.points, startYear],
  );
  const ticks = pickTicks(
    chartData.map((d) => d.label),
    CHART_AXIS_DEFAULTS.maxXTicks,
  );
  const yAxis = useMemo(
    () => nearDataAxis(chartData.flatMap((d) => [d.low ?? d.balance, d.high ?? d.balance])),
    [chartData],
  );
  const last = chartData.at(-1);
  const endLabel = inYears(values.years);

  const goalResult = forecast.goal;
  const goalText = goalSentence(goalResult, forecast.goalSearchYears, values.rate);

  const controls = (
    <div className={forecastControls()}>
      <SliderField
        format="currency"
        bands={SAVINGS_MONTHLY_BANDS}
        label={FORECAST.monthly}
        max={SAVINGS_MONTHLY_MAX}
        min={0}
        value={values.monthly}
        onChange={(value) => onChange("monthly", value)}
        onClear={() => onChange("monthly", null)}
      />
      <SliderField
        format="percent"
        // Whole rates read "4%", others keep one decimal place: "4.5%".
        fractionDigits={values.rate !== null && Number.isInteger(values.rate) ? 0 : 1}
        helperText={savedRate !== null ? FORECAST.rateHint : undefined}
        label={FORECAST.rate}
        max={10}
        min={0}
        step={0.1}
        value={values.rate}
        onChange={(value) => onChange("rate", value)}
        onClear={() => onChange("rate", null)}
      />
      <SliderField
        label={FORECAST.years}
        max={40}
        min={1}
        step={1}
        unitSuffix={` ${FORECAST.yearsSuffix}`}
        value={values.years}
        onChange={(value) => onChange("years", value)}
      />
      <CollapsibleDrawer title={FORECAST.options} variant="quiet">
        <div className={moreOptions()}>
          <div className={checkboxRow}>
            <Checkbox
              aria-describedby={TODAYS_MONEY_INFO_ID}
              checked={values.todaysMoney}
              data-testid="forecast-todays-money"
              id="forecast-todays-money"
              label={FORECAST.todaysMoney}
              onChange={(e) => onChange("todaysMoney", e.target.checked)}
            />
            <InfoTip descriptionId={TODAYS_MONEY_INFO_ID} term={FORECAST.todaysMoneyTerm}>
              {FORECAST.todaysMoneyInfo}
            </InfoTip>
          </div>
          <FormField
            label={FORECAST.goal}
            labelAddon={
              <InfoTip descriptionId={GOAL_INFO_ID} term={FORECAST.goal}>
                {FORECAST.goalInfo}
              </InfoTip>
            }
          >
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                aria-describedby={[field.describedBy, GOAL_INFO_ID].filter(Boolean).join(" ")}
                min={0}
                value={values.goal}
                onValueChange={(value) => onChange("goal", value)}
              />
            )}
          </FormField>
        </div>
      </CollapsibleDrawer>
    </div>
  );

  const content = (
    <div className={forecastContent()}>
      {/* The zone's one result card (E17 5A); the goal line is its sentence. */}
      {result.flat ? null : (
        <ResultBlock
          explain={forecastExplain(range !== null)}
          figure={forecastFigure(forecast)}
          id="savings-forecast-outcome"
          label={estimatedBalanceIn(values.years)}
          note={
            <>
              <span
                className={assumption}
                data-testid="savings-forecast-assumes"
                id="savings-forecast-assumes"
              >
                {forecastAssumption(forecast, values, savedRate)}
              </span>
              {goalText ? (
                <span
                  className={assumption}
                  data-testid="savings-forecast-goal"
                  id="savings-forecast-goal"
                >
                  {goalText}
                </span>
              ) : null}
            </>
          }
        />
      )}
      <ChartFigure
        dataTable={
          <>
            {/* The split behind the one outcome figure: kept here so the outcome shows one figure. */}
            <dl
              className={outcomeSupport()}
              data-testid="savings-forecast-split"
              id="savings-forecast-split"
            >
              <div className={outcomeSupportItem()}>
                <dt>{FORECAST.paidIn}</dt>
                <dd>{money(result.paidIn)}</dd>
              </div>
              <div className={outcomeSupportItem()}>
                <dt>{interestAt(values.rate)}</dt>
                <dd>{formatEstimate(result.interest)}</dd>
              </div>
            </dl>
            <BalanceByYearTable range={range} rate={values.rate} rows={chartData} />
          </>
        }
        notEnoughDataText={FORECAST.prompt}
        minPoints={2}
        pointCount={result.flat ? 0 : chartData.length}
        summary={
          result.flat
            ? FORECAST.flatSummary
            : forecastChartSummary(range !== null, values.todaysMoney)
        }
        // The outcome above names what the chart shows, so the title is for screen readers.
        hideTitle
        title={FORECAST.chartTitle}
      >
        <div className={chartWrap()}>
          <ResponsiveContainer height="100%" width="100%">
            <ComposedChart
              data={chartData}
              margin={{
                top: 36,
                right: CHART_AXIS_DEFAULTS.plotPaddingRight,
                left: -10,
                bottom: 0,
              }}
            >
              <XAxis
                axisLine={AXIS_LINE}
                dataKey="label"
                tick={({ x, y, payload, index }) => (
                  <text
                    className="recharts-cartesian-axis-tick-value"
                    dy={16}
                    textAnchor={xTickAnchor(index, ticks.length)}
                    x={x}
                    y={y}
                  >
                    {payload.value}
                  </text>
                )}
                tickLine={false}
                ticks={ticks}
                // The last label is end-anchored, so it sits half a label left of where recharts
                // places it. The shared gap keeps that shift clear of the label before it.
                minTickGap={chartXAxisProps.minTickGap}
              />
              <YAxis
                axisLine={AXIS_LINE}
                domain={yAxis.domain}
                // Every round tick is drawn (the set is already short), so £0 never drops out.
                interval={0}
                tickFormatter={(val) => formatAxisCurrency(Number(val))}
                tickLine={false}
                tickMargin={8}
                ticks={yAxis.ticks}
              />
              <Tooltip
                content={<ChartTooltip swatches={SWATCHES} valueFormatter={tooltipFigure} />}
                cursor={chartCursorProps}
              />
              {range ? (
                <Area
                  activeDot={false}
                  dataKey="band"
                  fill={chartColor("band")}
                  fillOpacity={1}
                  isAnimationActive={false}
                  name={rateRange(range)}
                  stroke="none"
                  type="monotone"
                />
              ) : null}
              {/* A line, not an area: the axis starts near the data, so a fill would overstate growth. */}
              <Line
                dataKey="balance"
                dot={false}
                isAnimationActive={false}
                name={range ? atRate(values.rate ?? 0) : "Estimated balance"}
                stroke={chartColor("wealth")}
                strokeDasharray="0 6"
                strokeLinecap="round"
                strokeWidth={3}
                type="monotone"
              />
              {last ? (
                <ReferenceDot
                  fill="none"
                  // Direct label on a chip whose right edge lines up with the end dot, above
                  // it and the band, so it reads as the dot's label (P10.3).
                  label={({ viewBox }: { viewBox?: { x?: number; y?: number } }) => {
                    const x = (viewBox?.x ?? 0) + CHIP_ANCHOR_X;
                    const y = (viewBox?.y ?? 0) - CHIP_ANCHOR_GAP;
                    const width = endLabel.length * CHIP_CHAR_WIDTH + CHIP_PADDING * 2;
                    return (
                      <g>
                        <rect
                          className={annotationChip()}
                          height={CHIP_HEIGHT}
                          rx={CHIP_HEIGHT / 2}
                          width={width}
                          x={x - width}
                          y={y - CHIP_HEIGHT}
                        />
                        <text
                          className={annotationText()}
                          dominantBaseline="middle"
                          textAnchor="end"
                          x={x - CHIP_PADDING}
                          y={y - CHIP_HEIGHT / 2}
                        >
                          {endLabel}
                        </text>
                      </g>
                    );
                  }}
                  r={0}
                  stroke="none"
                  x={last.label}
                  y={last.high ?? last.balance}
                />
              ) : null}
              {last ? (
                <ReferenceDot
                  fill={chartColor("wealth")}
                  r={5}
                  stroke="none"
                  x={last.label}
                  y={last.balance}
                />
              ) : null}
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      </ChartFigure>
    </div>
  );

  return (
    <SimulatorSplitLayout
      content={content}
      contentLabel="Estimate"
      controls={controls}
      controlsLabel="Estimate settings"
      controlsSpan={4}
    />
  );
};
