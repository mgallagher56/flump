import { endsWithMortgageLine, OVERPAY_CLEARS } from "@flump/copy/mortgage";
import { compareMortgageOverpayVsSave, rateFractionDigits } from "@flump/finance-engine";
import { formatDuration } from "@flump/finance-engine/mortgage";
import {
  ChartFigure,
  ChartLegend,
  CollapsibleDrawer,
  chartColor,
  controlProps,
  FormField,
  formatAxisCurrency,
  InfoTip,
  KpiCard,
  Num,
  ResultBlock,
  Select,
  SimulatorSplitLayout,
  SliderField,
  Th,
  useTableSort,
} from "@repo/ui";
import { useId, useMemo, useState } from "react";
import type { FC } from "react";
import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { ChartTooltip } from "~/features/charts/components/ChartTooltip/ChartTooltip";
import { chartBarCursorProps } from "~/features/charts/utils/chartProps";
import { OVERPAYMENT_RANGE } from "~/features/mortgage/components/OverpaymentSimulator/OverpaymentSimulator";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  chartWrapper,
  controlPanel,
  dataCell,
  dataTable,
  quietLine,
  resultsBody,
  totals,
} from "./OverpayVsSaveCompare.styles";

/** Bars read as filled swatches in the tooltip, keyed by each bar's dataKey. */
const BAR_SWATCHES = {
  "Money paid in": "area",
  Interest: "area",
} as const;

export interface OverpayVsSaveCompareProps {
  loanAmount: number;
  interestRate: number; // Mortgage Rate
  remainingTerm: number;
  /** The monthly amount compared. Shared with the Overpay tab through the scenario state. */
  overpayment: number;
  /** Sets the shared overpayment, so this tab and the Overpay tab always show one amount. */
  onOverpaymentChange: (value: number) => void;
  mortgageType?: "repayment" | "interest-only";
  /**
   * Whether the UK's tax rates on savings interest are offered: `useUkRules()`. Outside the UK the
   * tool works out no tax, and says the savings side is before tax. The UK when left out.
   */
  ukRules?: boolean;
}

const TAX_OPTIONS = [
  { value: "isa", label: "ISA or other tax-free savings (0% tax)" },
  { value: "basic", label: "Basic rate (20% tax)" },
  { value: "higher", label: "Higher rate (40% tax)" },
  { value: "additional", label: "Additional rate (45% tax)" },
] as const;

export const OverpayVsSaveCompare: FC<OverpayVsSaveCompareProps> = ({
  loanAmount,
  interestRate,
  remainingTerm,
  overpayment,
  onOverpaymentChange,
  mortgageType = "repayment",
  ukRules = true,
}) => {
  const { formatCurrency } = useFormatCurrency();
  const uid = useId().replaceAll(":", "");
  const savingsRateNoteId = `overpay-compare-rate-note-${uid}`;
  const horizonNoteId = `overpay-compare-years-note-${uid}`;
  const [savingsRate, setSavingsRate] = useState<number>(4.8); // Default 4.8% savings ROI
  const [taxBracket, setTaxBracket] = useState<string>("isa"); // 'isa' (0%), 'basic' (20%), 'higher' (40%), 'additional' (45%)
  const [horizonYears, setHorizonYears] = useState<number>(10); // Simulation horizon default 10 years

  const inputsKnown = loanAmount > 0 && interestRate > 0 && remainingTerm > 0;
  const horizonMax = Math.max(1, Math.floor(remainingTerm));
  const horizonValue = Math.min(horizonYears, horizonMax);

  // Tax bracket multiplier
  const taxMultiplier = useMemo(() => {
    switch (taxBracket) {
      case "basic":
        return 0.8; // 20% tax
      case "higher":
        return 0.6; // 40% tax
      case "additional":
        return 0.55; // 45% tax
      default:
        return 1.0; // Tax-free / ISA
    }
  }, [taxBracket]);

  const netSavingsRate = ukRules ? savingsRate * taxMultiplier : savingsRate;
  const interestLabel = ukRules
    ? "Interest saved or earned after tax"
    : "Interest saved, or earned before tax";

  // Comparison simulation via the finance engine
  const comparisonData = useMemo(
    () =>
      compareMortgageOverpayVsSave({
        loanAmount,
        annualRatePct: interestRate,
        termYears: remainingTerm,
        overpayment,
        netSavingsRatePct: netSavingsRate,
        horizonYears: Math.min(horizonYears, horizonMax),
        mortgageType,
      }),
    [
      loanAmount,
      interestRate,
      remainingTerm,
      overpayment,
      netSavingsRate,
      horizonYears,
      horizonMax,
      mortgageType,
    ],
  );

  const compared =
    comparisonData !== null && comparisonData !== "cleared" && overpayment > 0
      ? comparisonData
      : null;
  const chartData = compared
    ? [
        {
          name: "Overpay the mortgage",
          "Money paid in": compared.overpay.paidIn,
          Interest: compared.overpay.interest,
          Total: compared.overpay.total,
        },
        {
          name: "Save the money",
          "Money paid in": compared.save.paidIn,
          Interest: compared.save.interest,
          Total: compared.save.total,
        },
      ]
    : [];

  // Two options side by side: sorting only, in the order shown until a header sorts them.
  const { sortedRows, getSortProps } = useTableSort({
    rows: chartData,
    columns: {
      option: { value: (r) => r.name },
      paidIn: { value: (r) => r["Money paid in"], firstDirection: "desc" },
      interest: { value: (r) => r.Interest, firstDirection: "desc" },
      total: { value: (r) => r.Total, firstDirection: "desc" },
    },
  });

  const time = compared ? formatDuration(compared.months) : "";
  const worth = `Worth after ${time} (estimate)`;

  // Three inputs in view (the amount, the savings rate and its tax). The years compared are named
  // in the result's label, so their slider waits behind a quiet toggle.
  const controls = (
    <div className={controlPanel()}>
      <SliderField
        format="currency"
        label="Amount each month"
        bands={OVERPAYMENT_RANGE.bands}
        max={OVERPAYMENT_RANGE.max}
        min={OVERPAYMENT_RANGE.min}
        value={overpayment}
        onChange={onOverpaymentChange}
      />

      <SliderField
        describedBy={savingsRateNoteId}
        format="percent"
        fractionDigits={rateFractionDigits(savingsRate)}
        label="Savings interest rate"
        labelAddon={
          <InfoTip
            descriptionId={savingsRateNoteId}
            label="About the savings interest rate"
            term="Savings interest rate"
          >
            An assumption you choose. Change it to match your account.
          </InfoTip>
        }
        max={12}
        min={0.1}
        step={0.05}
        value={savingsRate}
        onChange={setSavingsRate}
      />

      {ukRules ? (
        <FormField label="Tax on your savings interest">
          {(field) => (
            <>
              <Select
                {...controlProps(field)}
                aria-describedby={
                  [field.describedBy, "overpay-compare-net-rate"].filter(Boolean).join(" ") ||
                  undefined
                }
                options={TAX_OPTIONS}
                value={taxBracket}
                onChange={(e) => setTaxBracket(e.target.value)}
              />
              {/* The tax choice's effect, kept beside it: a figure, not supporting text. */}
              <p
                className={quietLine}
                data-testid="overpay-compare-net-rate"
                id="overpay-compare-net-rate"
              >
                After tax:{" "}
                <Num
                  fractionDigits={rateFractionDigits(netSavingsRate)}
                  kind="percent"
                  size="sm"
                  value={netSavingsRate}
                />
              </p>
            </>
          )}
        </FormField>
      ) : null}

      <CollapsibleDrawer title="Show the years compared" variant="quiet">
        <SliderField
          describedBy={horizonNoteId}
          label="Years to compare"
          labelAddon={
            <InfoTip
              descriptionId={horizonNoteId}
              label="About the years to compare"
              term="Years to compare"
            >
              Whole years, up to the years left on your mortgage
            </InfoTip>
          }
          max={horizonMax}
          min={1}
          step={1}
          unitSuffix="years"
          value={horizonValue}
          onChange={setHorizonYears}
        />
      </CollapsibleDrawer>
    </div>
  );

  const content = (
    <div className={resultsBody()}>
      {compared === null ? (
        // The same one result card, empty: it says what to add, in place.
        <ResultBlock
          emptyPrompt={
            comparisonData === "cleared" && overpayment > 0
              ? OVERPAY_CLEARS
              : inputsKnown
                ? "Choose an amount each month to compare overpaying with saving."
                : "Add your mortgage balance, interest rate and years left to compare overpaying with saving."
          }
          figure={null}
          hideLabel
          id="overpay-compare-outcome"
          label="Overpaying compared with saving"
        />
      ) : (
        <>
          {/* Two cards of one size in one fixed order, whichever total is larger: the tool shows
              both and never says which gives more (advice policy R1). */}
          <div className={totals} id="overpay-compare-outcome">
            <KpiCard
              explain={[
                mortgageType === "interest-only"
                  ? "What you would owe less, and the lower interest payments along the way, added up with no interest earned on them."
                  : null,
                ukRules ? "Interest you do not pay on the mortgage is not taxed." : null,
                "Money overpaid on a mortgage usually cannot be taken back out.",
              ]
                .filter(Boolean)
                .join(" ")}
              label="Overpaying the mortgage"
              subtext={
                mortgageType === "interest-only"
                  ? `Less owed and lower interest payments after ${time} (estimate).`
                  : `${worth}.`
              }
              value={compared.overpay.total}
            />
            <KpiCard
              explain={
                ukRules
                  ? "Savings interest is taxed at the rate you chose."
                  : "Savings interest is shown before any tax on it."
              }
              label="Saving the money"
              subtext={`${worth}${ukRules ? "" : ", before any tax on the interest"}.`}
              value={compared.save.total}
            />
          </div>
          {compared.endsWithMortgage ? (
            <p className={quietLine}>{endsWithMortgageLine(compared.months)}</p>
          ) : null}

          <ChartFigure
            dataTable={
              <table className={dataTable}>
                <caption>Overpaying the mortgage compared with saving</caption>
                <thead>
                  <tr>
                    <Th bare scope="col" {...getSortProps("option")}>
                      Option
                    </Th>
                    <Th bare scope="col" {...getSortProps("paidIn")}>
                      Money paid in
                    </Th>
                    <Th bare scope="col" {...getSortProps("interest")}>
                      {interestLabel}
                    </Th>
                    <Th bare scope="col" {...getSortProps("total")}>
                      Total
                    </Th>
                  </tr>
                </thead>
                <tbody>
                  {sortedRows.map((row) => (
                    <tr key={row.name}>
                      <th scope="row">{row.name}</th>
                      <td className={dataCell}>{formatCurrency(row["Money paid in"])}</td>
                      <td className={dataCell}>{formatCurrency(row.Interest)}</td>
                      <td className={dataCell}>{formatCurrency(row.Total)}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            }
            summary={`After ${time} in this estimate, overpaying the mortgage is worth ${formatCurrency(compared.overpay.total)} and saving the money is worth ${formatCurrency(compared.save.total)}${ukRules ? "" : " before any tax on the interest"}.`}
            hideTitle
            legend={
              <ChartLegend
                id="overpay-compare-legend"
                items={[
                  {
                    id: "paid-in",
                    label: "Money paid in",
                    color: "primary",
                    swatch: "area",
                  },
                  { id: "interest", label: interestLabel, color: "wealth", swatch: "area" },
                ]}
                label="What the bars show"
              />
            }
            showSummary={false}
            title="Overpay or save comparison"
          >
            <div className={chartWrapper}>
              <ResponsiveContainer height="100%" width="100%">
                <BarChart data={chartData} margin={{ top: 10, right: 10, left: -10, bottom: 0 }}>
                  <CartesianGrid
                    stroke={chartColor("grid")}
                    strokeDasharray="3 3"
                    vertical={false}
                  />
                  <XAxis dataKey="name" fontSize={11} tickLine={false} />
                  <YAxis
                    axisLine={false}
                    fontSize={11}
                    tickFormatter={(val: number) => formatAxisCurrency(val)}
                    tickLine={false}
                  />
                  <Tooltip
                    content={<ChartTooltip swatches={BAR_SWATCHES} />}
                    cursor={chartBarCursorProps}
                  />
                  <Bar
                    dataKey="Money paid in"
                    fill={chartColor("primary")}
                    isAnimationActive={false}
                    radius={[4, 4, 0, 0]}
                    stackId="a"
                  />
                  <Bar
                    dataKey="Interest"
                    name={interestLabel}
                    fill={chartColor("wealth")}
                    isAnimationActive={false}
                    radius={[4, 4, 0, 0]}
                    stackId="a"
                  />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </ChartFigure>
        </>
      )}
    </div>
  );

  return (
    <SimulatorSplitLayout
      content={content}
      contentLabel="Overpay or save results"
      controls={controls}
      controlsLabel="Savings assumptions"
      controlsSpan={4}
    />
  );
};
