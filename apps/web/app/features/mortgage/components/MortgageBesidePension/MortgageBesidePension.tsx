import { endsWithMortgageLine } from "@flump/copy/mortgage";
import {
  BESIDE_PENSION,
  besidePensionAnnouncement,
  besidePensionGap,
  besidePensionSides,
  PAY_IN_OPTIONS,
  withdrawalTaxOption,
} from "@flump/copy/mortgageBesidePension";
import type { BesidePensionSide } from "@flump/copy/mortgageBesidePension";
import { rateFractionDigits } from "@flump/finance-engine";
import {
  MORTGAGE_BESIDE_PENSION_START,
  pensionPayInChoices,
  selectMortgageBesidePension,
  withdrawalTaxChoices,
} from "@flump/finance-engine/mortgage-beside-pension";
import type {
  MortgageBesidePensionSaved,
  PensionPayIn,
} from "@flump/finance-engine/mortgage-beside-pension";
import {
  CollapsibleDrawer,
  controlProps,
  DataList,
  FormField,
  LiveRegion,
  ResultBlock,
  Select,
  SimulatorSplitLayout,
  SliderField,
} from "@repo/ui";
import { useId, useMemo } from "react";
import type { FC } from "react";
import { OVERPAYMENT_RANGE } from "~/features/mortgage/components/OverpaymentSimulator/OverpaymentSimulator";
import {
  controlPanel,
  lines,
  note,
  results,
  rowFigure,
  side,
  sides,
  sideTitle,
  total,
  totalFigure,
  totalLabel,
} from "./MortgageBesidePension.styles";

/**
 * The tool's own inputs, null where it starts. The page holds them, so Reset clears them with the
 * rest of the zone.
 */
export type BesidePensionInputs = {
  /** The first way that can be worked out, until one is chosen. */
  payIn: PensionPayIn | null;
  growthPct: number | null;
  withdrawalTaxPct: number | null;
  years: number | null;
};

export interface MortgageBesidePensionProps {
  loanAmount: number;
  interestRate: number;
  remainingTerm: number;
  mortgageType?: "repayment" | "interest-only";
  /** Less take-home pay each month, on both sides. Shared with the Overpay tab. */
  overpayment: number;
  onOverpaymentChange: (value: number) => void;
  inputs: BesidePensionInputs;
  onInputChange: <K extends keyof BesidePensionInputs>(
    key: K,
    value: BesidePensionInputs[K],
  ) => void;
  /** The saved pay, pension contribution and accounts the pension side reads. */
  saved: MortgageBesidePensionSaved;
  /** The day the figures are worked out from. */
  today: Date;
}

/**
 * The same amount less take-home pay each month, overpaid on the mortgage beside paid into a
 * pension (docs/audit/plans/E16-overpay-beside-pension-plan.md). UK only, behind the
 * `overpayBesidePension` area. Both sides are the same card with the same rows, the mortgage first
 * whatever the figures: no difference, no winner, no chart and no way on to do either (advice
 * policy R1, R2). What each side leaves out stays in view, never behind a control (R4).
 */
export const MortgageBesidePension: FC<MortgageBesidePensionProps> = ({
  loanAmount,
  interestRate,
  remainingTerm,
  mortgageType = "repayment",
  overpayment,
  onOverpaymentChange,
  inputs,
  onInputChange,
  saved,
  today,
}) => {
  const ids = useId().replaceAll(":", "");
  const { payIn: chosenPayIn } = inputs;
  const growthPct = inputs.growthPct ?? MORTGAGE_BESIDE_PENSION_START.growthPct;
  const withdrawalTaxPct =
    inputs.withdrawalTaxPct ?? MORTGAGE_BESIDE_PENSION_START.withdrawalTaxPct;
  const years = inputs.years ?? MORTGAGE_BESIDE_PENSION_START.years;
  // Back where it starts is null, so it does not count as a change.
  const setNumber = (key: keyof typeof MORTGAGE_BESIDE_PENSION_START, value: number) =>
    onInputChange(key, value === MORTGAGE_BESIDE_PENSION_START[key] ? null : value);

  const payInChoices = useMemo(() => pensionPayInChoices(saved.profile), [saved.profile]);
  const taxChoices = useMemo(
    () => withdrawalTaxChoices(saved.profile, today),
    [saved.profile, today],
  );
  const payIn =
    chosenPayIn !== null && payInChoices.includes(chosenPayIn) ? chosenPayIn : payInChoices[0];

  const result = useMemo(
    () =>
      selectMortgageBesidePension({
        loanAmount,
        annualRatePct: interestRate,
        termYears: remainingTerm,
        mortgageType,
        monthly: overpayment,
        years,
        payIn,
        growthPct,
        withdrawalTaxPct,
        saved,
        today,
      }),
    [
      loanAmount,
      interestRate,
      remainingTerm,
      mortgageType,
      overpayment,
      years,
      payIn,
      growthPct,
      withdrawalTaxPct,
      saved,
      today,
    ],
  );
  const maxYears =
    result.status === "ready" ? result.maxYears : Math.max(1, Math.ceil(remainingTerm));

  const options =
    result.status === "ready"
      ? besidePensionSides(result, {
          payIn,
          salarySacrifice: saved.profile?.isSalarySacrifice === true,
          growthPct,
          withdrawalTaxPct,
          interestOnly: mortgageType === "interest-only",
          monthly: overpayment,
        })
      : null;

  // The gap is read too, so the first totals are a change from it and figures never go silently.
  const outcome =
    result.status === "unavailable"
      ? besidePensionGap(result.gap)
      : besidePensionAnnouncement(options ?? []);

  const controls = (
    <div className={controlPanel}>
      <SliderField
        bands={OVERPAYMENT_RANGE.bands}
        format="currency"
        helperText={BESIDE_PENSION.monthlyHint}
        label={BESIDE_PENSION.monthly}
        max={OVERPAYMENT_RANGE.max}
        min={OVERPAYMENT_RANGE.min}
        value={overpayment}
        onChange={onOverpaymentChange}
      />
      {payInChoices.length > 1 ? (
        <FormField label={BESIDE_PENSION.payIn}>
          {(field) => (
            <Select
              {...controlProps(field)}
              options={payInChoices.map((value) => ({ value, label: PAY_IN_OPTIONS[value] }))}
              value={payIn}
              onChange={(event) =>
                onInputChange(
                  "payIn",
                  payInChoices.slice(1).find((value) => value === event.target.value) ?? null,
                )
              }
            />
          )}
        </FormField>
      ) : null}
      <SliderField
        format="percent"
        fractionDigits={rateFractionDigits(growthPct)}
        helperText={BESIDE_PENSION.growthHint}
        label={BESIDE_PENSION.growth}
        max={12}
        min={0}
        step={0.5}
        value={growthPct}
        onChange={(value) => setNumber("growthPct", value)}
      />
      <CollapsibleDrawer title={BESIDE_PENSION.more} variant="quiet">
        <div className={controlPanel}>
          <FormField hint={BESIDE_PENSION.withdrawalTaxHint} label={BESIDE_PENSION.withdrawalTax}>
            {(field) => (
              <Select
                {...controlProps(field)}
                options={taxChoices.map((rate) => ({
                  value: String(rate),
                  label: withdrawalTaxOption(rate),
                }))}
                value={String(withdrawalTaxPct)}
                onChange={(event) => setNumber("withdrawalTaxPct", Number(event.target.value))}
              />
            )}
          </FormField>
          <SliderField
            label={BESIDE_PENSION.years}
            max={maxYears}
            min={1}
            step={1}
            unitSuffix="years"
            value={Math.min(years, maxYears)}
            onChange={(value) => setNumber("years", value)}
          />
        </div>
      </CollapsibleDrawer>
    </div>
  );

  const content = (
    <div className={results}>
      <LiveRegion debounceMs={1000} message={outcome} visuallyHidden />
      {options === null || result.status === "unavailable" ? (
        <ResultBlock
          emptyPrompt={result.status === "unavailable" ? besidePensionGap(result.gap) : null}
          figure={null}
          hideLabel
          id="mortgage-beside-pension-gap"
          label={BESIDE_PENSION.results}
        />
      ) : (
        <>
          <div className={sides}>
            {options.map((option) => (
              <Side headingId={`${ids}-${option.id}`} key={option.id} option={option} />
            ))}
          </div>
          {result.endsWithMortgage ? (
            <p className={note}>{endsWithMortgageLine(result.months)}</p>
          ) : null}
          <p className={note}>{BESIDE_PENSION.held}</p>
        </>
      )}
    </div>
  );

  return (
    <SimulatorSplitLayout
      content={content}
      contentLabel={BESIDE_PENSION.results}
      controls={controls}
      controlsLabel={BESIDE_PENSION.inputs}
      controlsSpan={4}
    />
  );
};

const Side: FC<{ headingId: string; option: BesidePensionSide }> = ({ headingId, option }) => (
  <section
    aria-labelledby={headingId}
    className={side}
    data-testid={`mortgage-beside-pension-${option.id}`}
  >
    <h3 className={sideTitle} id={headingId}>
      {option.title}
    </h3>
    <p className={total}>
      <span className={totalLabel}>{option.totalLabel}</span>{" "}
      <span className={totalFigure}>{option.total}</span>
    </p>
    <DataList
      items={option.rows.map((row) => ({
        id: row.id,
        label: row.label,
        valueDisplay: <span className={rowFigure}>{row.value}</span>,
      }))}
      label={option.title}
    />
    <ul className={lines}>
      {option.lines.map((line) => (
        <li key={line}>{line}</li>
      ))}
    </ul>
  </section>
);
