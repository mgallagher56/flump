import { formatDuration, formatRate, selectOverpayment } from "@flump/finance-engine";
import {
  CHART_INK,
  ChartFigure,
  ChartLegend,
  chartColor,
  formatAxisCurrency,
  formatMonthTick,
  InfoTip,
  niceYDomain,
  ResultBlock,
  SimulatorSplitLayout,
  SliderField,
  Th,
  useChartFigure,
  useTableSort,
} from "@repo/ui";
import type { SliderBand } from "@repo/ui";
import { useId, useMemo, useState } from "react";
import type { FC } from "react";
import { Area, AreaChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import { chartCursorProps } from "~/features/charts/utils/chartProps";
import { evenYearTicks, maxYearTicks } from "~/features/mortgage/chartAxis";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { formatEstimate } from "~/utils/roundEstimate";
import {
  chartWrap,
  controlsBody,
  dataCell,
  dataTable,
  outcomeColumn,
} from "./OverpaymentSimulator.styles";

/**
 * The chart's data table, a row a year. It keeps year order until a header sorts it, and has no
 * filter: it is a schedule.
 */
const BalanceByYearTable: FC<{
  rows: ReadonlyArray<ChartRow>;
  hasOverpayment: boolean;
  formatCurrency: (value: number) => string;
}> = ({ rows, hasOverpayment, formatCurrency }) => {
  const { sortedRows, getSortProps } = useTableSort({
    rows,
    columns: {
      year: { value: (r) => Number(r.year) },
      standard: { value: (r) => r.standard, firstDirection: "desc" },
      overpay: { value: (r) => r.overpay, firstDirection: "desc" },
    },
  });
  return (
    <table className={dataTable()}>
      <caption>
        {hasOverpayment
          ? "Mortgage balance by year, no overpayment and with overpayment"
          : "Mortgage balance by year"}
      </caption>
      <thead>
        <tr>
          <Th bare scope="col" {...getSortProps("year")}>
            Year
          </Th>
          <Th bare scope="col" {...getSortProps("standard")}>
            {hasOverpayment ? "Balance owed, no overpayment" : "Balance owed"}
          </Th>
          {hasOverpayment ? (
            <Th bare scope="col" {...getSortProps("overpay")}>
              Balance owed, with overpayment
            </Th>
          ) : null}
        </tr>
      </thead>
      <tbody>
        {sortedRows.map((row) => (
          <tr key={row.year}>
            <th className={dataCell} scope="row">
              {row.year}
            </th>
            <td className={dataCell}>{formatCurrency(row.standard)}</td>
            {hasOverpayment ? <td className={dataCell}>{formatCurrency(row.overpay)}</td> : null}
          </tr>
        ))}
      </tbody>
    </table>
  );
};

export interface OverpaymentSimulatorProps {
  loanAmount: number;
  interestRate: number;
  remainingTerm: number;
  overpayment: number;
  onOverpaymentChange: (val: number) => void;
  mortgageType?: "repayment" | "interest-only";
}

/**
 * The early repayment charge fact, behind the info button beside the overpayment slider. The button
 * renders it hidden too, so the slider names it in `aria-describedby` and it is read with the field.
 */
export const OVERPAYMENT_ERC_NOTE =
  "Many fixed-rate deals allow overpayments of up to 10% of the balance a year with no charge. Above that, an early repayment charge (ERC) may apply. Your lender's terms set out the limit.";

/**
 * The empty prompt names only the figures still missing (P40): a buy to let with its balance and
 * rate saved is asked for the years left alone, which "Starting figures" below takes.
 */
export const overpayEmptyPrompt = (
  loanAmount: number,
  interestRate: number,
  remainingTerm: number,
): string => {
  const missing = [
    loanAmount > 0 ? null : "balance",
    interestRate > 0 ? null : "interest rate",
    remainingTerm > 0 ? null : "years left",
  ].filter((x): x is string => x !== null);
  // Every figure is there but the engine still has no answer (for example no scheduled payment).
  if (missing.length === 0) {
    return "Check your starting figures to see what overpaying would change.";
  }
  if (missing.length === 1 && missing[0] === "years left") {
    return "Add the years left under Starting figures to see what overpaying would change.";
  }
  const list =
    missing.length > 1 ? `${missing.slice(0, -1).join(", ")} and ${missing.at(-1)}` : missing[0];
  return `Add your ${list} to see what overpaying would change.`;
};

/**
 * The overpayment slider range, shared with the overpay or save tool so both tabs agree: £20 steps
 * to £2,500 (the old range, unchanged), then £100 steps to £10,000. The typed box takes any pound
 * up to the top; the limits note says where a lender may charge.
 */
export const OVERPAYMENT_RANGE = {
  min: 0,
  max: 10_000,
  bands: [
    { upTo: 2500, step: 20 },
    { upTo: 10_000, step: 100 },
  ],
} as const satisfies { min: number; max: number; bands: ReadonlyArray<SliderBand> };

interface ChartRow {
  /** Calendar year, as "2030". */
  year: string;
  /** Month and year of the point, as "Nov 2030": the tooltip label. */
  month: string;
  standard: number;
  overpay: number;
}

interface PlotProps {
  rows: ReadonlyArray<ChartRow>;
  showOverpay: boolean;
  standardName: string;
  overpayName: string;
  gradientId: string;
}

/**
 * The drawing. Reads ticks from the enclosing ChartFigure. Lines carry no direct labels: one line
 * is named by the figure title, two by the figure's legend.
 */
const Plot: FC<PlotProps> = ({ rows, showOverpay, standardName, overpayName, gradientId }) => {
  const { maxTicks, plotPaddingRight } = useChartFigure();
  // Measured so a narrow plot keeps to a few year ticks (0 until measured: treated as wide).
  const [width, setWidth] = useState(0);
  const ticks = evenYearTicks(
    rows.map((row) => row.year),
    maxYearTicks(width, maxTicks),
  );
  const lastYear = rows.at(-1)?.year;
  // A little headroom over the balance, not a jump to the next round £100k.
  const domain = niceYDomain(
    rows.flatMap((row) => (showOverpay ? [row.standard, row.overpay] : [row.standard])),
    { padRatio: 0.05 },
  );
  return (
    <div className={chartWrap()}>
      <ResponsiveContainer height="100%" width="100%" onResize={(w) => setWidth(w)}>
        <AreaChart
          data={[...rows]}
          margin={{ top: 24, right: plotPaddingRight, left: -10, bottom: 0 }}
        >
          <defs>
            <linearGradient id={gradientId} x1="0" x2="0" y1="0" y2="1">
              <stop offset="5%" stopColor={chartColor("debt")} stopOpacity={0.12} />
              <stop offset="95%" stopColor={chartColor("debt")} stopOpacity={0} />
            </linearGradient>
          </defs>
          <XAxis
            axisLine={false}
            dataKey="year"
            interval={0}
            tick={(tick: {
              x?: number | string;
              y?: number | string;
              index?: number;
              payload?: { value?: string | number };
            }) => (
              <text
                fill={CHART_INK.axisText}
                fontSize={11}
                textAnchor={tick.payload?.value === lastYear ? "end" : "middle"}
                x={Number(tick.x ?? 0)}
                y={Number(tick.y ?? 0) + 12}
              >
                {tick.payload?.value}
              </text>
            )}
            tickLine={false}
            tickMargin={8}
            ticks={ticks}
          />
          <YAxis
            axisLine={false}
            domain={domain}
            fontSize={11}
            tickFormatter={(val) => formatAxisCurrency(Number(val))}
            tickLine={false}
            tickMargin={8}
          />
          <Tooltip
            content={
              <ChartTooltip
                labelFormatter={(year, payload) => {
                  const row: unknown = payload[0]?.payload;
                  const month =
                    typeof row === "object" && row !== null && "month" in row
                      ? row.month
                      : undefined;
                  return typeof month === "string" ? month : String(year);
                }}
              />
            }
            cursor={chartCursorProps}
          />
          <Area
            activeDot={{ r: 6 }}
            dataKey="standard"
            fill={`url(#${gradientId})`}
            isAnimationActive={false}
            name={standardName}
            stroke={chartColor("debt")}
            strokeWidth={3}
            type="monotone"
          />
          {showOverpay ? (
            <Area
              activeDot={{ r: 6 }}
              dataKey="overpay"
              fill="none"
              isAnimationActive={false}
              name={overpayName}
              stroke={chartColor("projection")}
              strokeDasharray="7 6"
              strokeWidth={3}
              type="monotone"
            />
          ) : null}
        </AreaChart>
      </ResponsiveContainer>
    </div>
  );
};

export const OverpaymentSimulator: FC<OverpaymentSimulatorProps> = ({
  loanAmount,
  interestRate,
  remainingTerm,
  overpayment,
  onOverpaymentChange,
  mortgageType = "repayment",
}) => {
  const { formatCurrency } = useFormatCurrency();
  const uid = useId().replaceAll(":", "");
  const gradientId = `overpay-standard-${uid}`;
  const ercNoteId = `overpayment-erc-note-${uid}`;
  const isInterestOnly = mortgageType === "interest-only";
  // A zero (or negative) input means the user has not told us that figure yet.
  const hasInputs = loanAmount > 0 && interestRate > 0 && remainingTerm > 0;

  // Run amortisation schedules via the finance engine
  const simulation = useMemo(() => {
    if (!hasInputs) {
      return null;
    }

    // The schedules, the payment with the extra and the yearly rows come from the engine, which
    // the mobile app reads too (E12 S11).
    const selected = selectOverpayment(
      { loanAmount, interestRate, remainingTerm, overpayment },
      mortgageType,
      new Date(),
    );
    if (!selected) {
      return null;
    }

    const {
      monthlyScheduled,
      standardTotalInterest,
      overpayTotalInterest,
      interestSaved,
      monthsSaved,
      newTermMonths,
      principalReduced,
      totalMonths,
    } = selected.result;

    // Built from a "YYYY-MM" key so the month never shifts with the time zone ("Sep", never "Sept").
    const chartData: Array<ChartRow> = selected.rows.map((row) => ({
      year: String(row.year),
      month: formatMonthTick(`${row.year}-${String(row.month).padStart(2, "0")}`),
      standard: row.standard,
      overpay: row.overpay,
    }));

    return {
      monthlyScheduled,
      paymentWithExtra: selected.paymentWithExtra,
      standardTotalInterest,
      overpayTotalInterest,
      interestSaved,
      monthsSaved,
      newTermMonths,
      principalReduced,
      totalMonths,
      chartData,
    };
  }, [hasInputs, loanAmount, interestRate, remainingTerm, overpayment, mortgageType]);

  const interestSaved = simulation?.interestSaved ?? null;
  const monthsSaved = simulation?.monthsSaved ?? null;
  const showBulletReduced = isInterestOnly && monthsSaved === 0;

  const controls = (
    <div className={controlsBody()}>
      <SliderField
        describedBy={ercNoteId}
        format="currency"
        label="Extra each month"
        labelAddon={
          <InfoTip
            descriptionId={ercNoteId}
            label="About overpayment limits"
            term="Overpayment limits"
          >
            {OVERPAYMENT_ERC_NOTE}
          </InfoTip>
        }
        bands={OVERPAYMENT_RANGE.bands}
        max={OVERPAYMENT_RANGE.max}
        min={OVERPAYMENT_RANGE.min}
        value={overpayment}
        onChange={onOverpaymentChange}
      />
    </div>
  );

  if (simulation === null) {
    return (
      <SimulatorSplitLayout
        content={
          <ResultBlock
            emptyPrompt={overpayEmptyPrompt(loanAmount, interestRate, remainingTerm)}
            figure={null}
            hideLabel
            id="overpayment-empty"
            label="Paid off sooner by"
          />
        }
        contentLabel="Overpayment results"
        controls={controls}
        controlsLabel="Overpayment settings"
        controlsSpan={4}
      />
    );
  }

  const chartData = simulation.chartData;
  const hasOverpayment = overpayment > 0;
  const standardTermLabel = formatDuration(simulation.totalMonths);

  const outcomeText = showBulletReduced
    ? `${formatCurrency(simulation.principalReduced)} less`
    : monthsSaved !== null && monthsSaved > 0
      ? formatDuration(monthsSaved)
      : "The same payoff date";

  const standardName = hasOverpayment ? "No overpayment" : "Balance owed";
  // The slider's value pill names the amount, so the line's name does not repeat it.
  const overpayName = "With overpayment";
  // The one assumption, stated with the result it qualifies (copy guide 4.4).
  const rateAssumption = `Assumes the rate stays at ${formatRate(interestRate)} for the whole term.`;

  const content = (
    <div className={outcomeColumn()}>
      {/* The tool's one result card (E17 5A): the change, one note (the interest and the rate
          assumption) and one supporting row. At £0 there is no change to state: one short prompt
          and the assumption (the payment and the term are already on the page). */}
      <ResultBlock
        emptyPrompt="Move the slider to see what changes"
        figure={hasOverpayment ? outcomeText : null}
        hideLabel={!hasOverpayment}
        id="overpayment-outcome"
        label={showBulletReduced ? "Less to repay at the end of the term" : "Paid off sooner by"}
        note={
          hasOverpayment
            ? `Less interest in total (estimate): ${formatEstimate(interestSaved ?? 0)}. ${rateAssumption}`
            : rateAssumption
        }
        row={
          hasOverpayment
            ? {
                label: isInterestOnly
                  ? "Interest payment with the extra"
                  : "Monthly payment with the extra",
                value: formatCurrency(simulation.paymentWithExtra),
              }
            : undefined
        }
      />

      <ChartFigure
        dataTable={
          <BalanceByYearTable
            formatCurrency={formatCurrency}
            hasOverpayment={hasOverpayment}
            rows={chartData}
          />
        }
        // One line is named by the title; two are named by the legend, never by labels on the plot.
        directLabels={false}
        legend={
          hasOverpayment ? (
            <ChartLegend
              items={[
                { id: "standard", label: standardName, color: "debt" },
                { id: "overpay", label: overpayName, color: "projection", swatch: "dashed" },
              ]}
            />
          ) : undefined
        }
        seriesCount={hasOverpayment ? 2 : 1}
        summary={
          hasOverpayment && interestSaved !== null && interestSaved > 0
            ? `Illustration: overpaying ${formatCurrency(overpayment)} a month means ${formatEstimate(interestSaved)} less interest in total${
                monthsSaved !== null && monthsSaved > 0
                  ? ` and the mortgage paid off ${formatDuration(monthsSaved)} sooner`
                  : ""
              }.`
            : isInterestOnly
              ? `Illustration: the balance owed stays at ${formatCurrency(loanAmount)} for the whole term.`
              : `Illustration: the mortgage is paid off over ${standardTermLabel}.`
        }
        // The outcome above already says what changes (and at £0 the summary would only repeat
        // the term), so the summary stays for screen readers.
        showSummary={false}
        hideTitle
        title="Mortgage balance by year"
      >
        <Plot
          gradientId={gradientId}
          overpayName={overpayName}
          rows={chartData}
          showOverpay={hasOverpayment}
          standardName={standardName}
        />
      </ChartFigure>
    </div>
  );

  return (
    <SimulatorSplitLayout
      content={content}
      contentLabel="Overpayment results"
      controls={controls}
      controlsLabel="Overpayment settings"
      controlsSpan={4}
    />
  );
};
