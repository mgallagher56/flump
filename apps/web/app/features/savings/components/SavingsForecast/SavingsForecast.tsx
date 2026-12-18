import {
  formatSavingsDuration as formatDuration,
  formatSavingsYears as formatYears,
  selectSavingsForecast,
  TODAYS_MONEY_INFLATION,
} from "@flump/finance-engine";
import type { SavingsForecastValues as EngineForecastValues } from "@flump/finance-engine";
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
  Money,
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
import type { FC, ReactNode } from "react";
import {
  Line,
  LineChart,
  ReferenceDot,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ChartTooltip } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import { chartCursorProps, chartXAxisProps } from "~/features/charts/utils/chartProps";
import {
  SAVINGS_MONTHLY_BANDS,
  SAVINGS_MONTHLY_MAX,
} from "~/features/savings/components/DepositTimeline/DepositTimeline";
import { formatEstimate } from "~/utils/roundEstimate";
import { nearDataAxis } from "~/utils/yAxisTicks";
import {
  annotationChip,
  annotationText,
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

export const FORECAST_PROMPT =
  "Add a monthly amount or an interest rate to see how your savings could grow.";

export interface SavingsForecastProps {
  values: SavingsForecastValues;
  onChange: <K extends keyof SavingsForecastValues>(
    key: K,
    value: SavingsForecastValues[K],
  ) => void;
  /** Today's total across the saved accounts. */
  startingBalance: number;
  /**
   * The change in take-home pay a month handed over from Take-home pay: added to the monthly
   * amount for a rise, taken off it for less pay, never below £0 (`forecastMonthlyIn`).
   */
  payChangeMonthly?: number;
  /** The removable pay change row, shown above the inputs when a pay change was handed over. */
  payChange?: ReactNode;
  /** Calendar year of "today", for the chart axis. */
  startYear?: number;
}

const pounds = new Intl.NumberFormat("en-GB", {
  style: "currency",
  currency: "GBP",
  maximumFractionDigits: 0,
});

/** Chip geometry for the end label, in SVG units (one unit per CSS pixel). */
const CHIP_HEIGHT = 22;
const CHIP_PADDING = 8;
const CHIP_CHAR_WIDTH = 7;
/** The chip's right edge sits on the end dot's right edge (its radius), just above the dot. */
const CHIP_ANCHOR_X = 5;
const CHIP_ANCHOR_GAP = 9;

/** Whole pounds, en-GB (P8). */
const money = (n: number): string => pounds.format(Math.round(n));

/** The engine's forecast (E12 S12): the typed monthly amount plus any handed-over pay change. */
const runForecast = (values: EngineForecastValues, starting: number, payChange: number) =>
  selectSavingsForecast(values, starting, payChange);

/** The one outcome line, for the zone's announcement. */
export function forecastOutcomeText(
  values: SavingsForecastValues,
  startingBalance: number,
  payChangeMonthly = 0,
): string {
  const result = runForecast(values, startingBalance, payChangeMonthly).projection;
  if (result.flat) {
    return FORECAST_PROMPT;
  }
  return `${formatEstimate(result.final)} in ${formatYears(values.years)}`;
}

/** The year-by-year balances, in year order until a header sorts them. A schedule: no filter. */
const BalanceByYearTable: FC<{ rows: ReadonlyArray<{ label: string; balance: number }> }> = ({
  rows,
}) => {
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      year: { value: (r) => Number(r.label) },
      balance: { value: (r) => r.balance, firstDirection: "desc" },
    },
  });
  return (
    <Table caption="Estimated savings balance by year">
      <THead>
        <tr>
          <Th {...getSortProps("year")}>Year</Th>
          <Th numeric {...getSortProps("balance")}>
            Estimated balance
          </Th>
        </tr>
      </THead>
      <TBody>
        {sortedRows.map((row) => (
          <tr key={row.label}>
            <Td>{row.label}</Td>
            <Td numeric>
              <Money size="sm" value={row.balance} />
            </Td>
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
  startingBalance,
  payChangeMonthly = 0,
  payChange,
  startYear = new Date().getFullYear(),
}) => {
  const forecast = useMemo(
    () => runForecast(values, startingBalance, payChangeMonthly),
    [values, startingBalance, payChangeMonthly],
  );
  const result = forecast.projection;

  const chartData = useMemo(
    () => result.points.map((p) => ({ label: String(startYear + p.year), balance: p.balance })),
    [result.points, startYear],
  );
  const ticks = pickTicks(
    chartData.map((d) => d.label),
    CHART_AXIS_DEFAULTS.maxXTicks,
  );
  const yAxis = useMemo(() => nearDataAxis(chartData.map((d) => d.balance)), [chartData]);
  const last = chartData.at(-1);
  const endLabel = `In ${formatYears(values.years)}`;

  const goalResult = forecast.goal;
  const goalText =
    goalResult === null
      ? null
      : goalResult.status === "reached"
        ? "Your starting amount is already above your goal."
        : goalResult.status === "months"
          ? `Estimated time to reach your goal: ${formatDuration(goalResult.months)}`
          : `This estimate does not reach your goal within ${formatYears(forecast.goalSearchYears)}.`;

  const controls = (
    <div className={forecastControls()}>
      {payChange}
      <SliderField
        format="currency"
        bands={SAVINGS_MONTHLY_BANDS}
        label="Monthly amount"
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
        label="Rate (AER)"
        max={10}
        min={0}
        step={0.1}
        value={values.rate}
        onChange={(value) => onChange("rate", value)}
        onClear={() => onChange("rate", null)}
      />
      <SliderField
        label="Years ahead"
        max={40}
        min={1}
        step={1}
        unitSuffix=" years"
        value={values.years}
        onChange={(value) => onChange("years", value)}
      />
      <CollapsibleDrawer title="Goal and inflation options" variant="quiet">
        <div className={moreOptions()}>
          <div className={checkboxRow}>
            <Checkbox
              aria-describedby={TODAYS_MONEY_INFO_ID}
              checked={values.todaysMoney}
              data-testid="forecast-todays-money"
              id="forecast-todays-money"
              label="Show in today's money"
              onChange={(e) => onChange("todaysMoney", e.target.checked)}
            />
            <InfoTip descriptionId={TODAYS_MONEY_INFO_ID} term="Today's money">
              {`Allows for ${TODAYS_MONEY_INFLATION}% a year inflation, as the retirement plan does.`}
            </InfoTip>
          </div>
          <FormField
            label="Your own goal"
            labelAddon={
              <InfoTip descriptionId={GOAL_INFO_ID} term="Your own goal">
                See how long it could take to reach an amount.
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
          figure={formatEstimate(result.final)}
          id="savings-forecast-outcome"
          label={`Estimated balance in ${formatYears(values.years)}`}
          note={
            goalText ? (
              <span data-testid="savings-forecast-goal" id="savings-forecast-goal">
                {goalText}
              </span>
            ) : undefined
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
                <dt>You pay in</dt>
                <dd>{money(result.paidIn)}</dd>
              </div>
              <div className={outcomeSupportItem()}>
                <dt>Interest</dt>
                <dd>{formatEstimate(result.interest)}</dd>
              </div>
            </dl>
            <BalanceByYearTable rows={chartData} />
          </>
        }
        notEnoughDataText={FORECAST_PROMPT}
        pointCount={result.flat ? 0 : chartData.length}
        summary={
          result.flat
            ? "In this estimate your balance stays the same."
            : `Estimated balance each year${values.todaysMoney ? " in today's money" : ""}, with interest added monthly.`
        }
        // The outcome above names what the chart shows, so the title is for screen readers.
        hideTitle
        title="Estimated savings balance"
      >
        <div className={chartWrap()}>
          <ResponsiveContainer height="100%" width="100%">
            <LineChart
              data={chartData}
              margin={{
                top: 36,
                right: CHART_AXIS_DEFAULTS.plotPaddingRight,
                left: -10,
                bottom: 0,
              }}
            >
              <XAxis
                axisLine={false}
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
                axisLine={false}
                domain={yAxis.domain}
                // Every round tick is drawn (the set is already short), so £0 never drops out.
                interval={0}
                tickFormatter={(val) => formatAxisCurrency(Number(val))}
                tickLine={false}
                tickMargin={8}
                ticks={yAxis.ticks}
              />
              <Tooltip content={<ChartTooltip />} cursor={chartCursorProps} />
              {/* A line, not an area: the axis starts near the data, so a fill would overstate growth. */}
              <Line
                dataKey="balance"
                dot={false}
                isAnimationActive={false}
                name="Estimated balance"
                stroke={chartColor("wealth")}
                strokeDasharray="5 5"
                strokeWidth={2}
                type="monotone"
              />
              {last ? (
                <ReferenceDot
                  fill={chartColor("wealth")}
                  // Direct label on a chip whose right edge lines up with the end dot, just above
                  // it, so it reads as the dot's label (P10.3).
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
                  r={5}
                  stroke="none"
                  x={last.label}
                  y={last.balance}
                />
              ) : null}
            </LineChart>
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
