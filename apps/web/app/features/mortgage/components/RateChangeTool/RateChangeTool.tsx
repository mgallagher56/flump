import {
  DEFAULT_RATE_CHANGE_DELTA_PCT,
  formatLongMonthYear as formatMonthYear,
  RATE_CHANGE_LIMITS,
  rateChangeFixEnd,
  rateChangeView,
} from "@flump/finance-engine/mortgage-estimates";
import { ResultBlock, SimulatorSplitLayout, SliderField } from "@repo/ui";
import { useEffect, useMemo, useState } from "react";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import {
  basisText,
  comparisonLabel,
  comparisonList,
  comparisonRow,
  comparisonValue,
  controlsColumn,
  outcomeColumn,
} from "./RateChangeTool.styles";

export interface RateChangeToolProps {
  loanGbp: number | null;
  annualRatePct: number | null;
  termYears: number | null;
  deltaPct?: number;
  mortgageType?: "repayment" | "interest-only";
  fixEndDate?: string | null;
  currentMonthlyPaymentGbp?: number | null;
  mode?: "new-loan" | "saved-mortgage";
  referenceDate?: Date;
  onLoanChange?: (value: number | null) => void;
  onRateChange?: (value: number | null) => void;
  onDeltaChange?: (value: number) => void;
}

const rateFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

/**
 * Compares monthly mortgage payments at the current/chosen rate, plus N percentage points, and
 * minus N percentage points (floored at 0%). When a future `fixEndDate` is present, projects the
 * balance to the fix-end date via `estimateMortgageAtFixEnd` (E39 sections 4c, 6, 10a MA5).
 */
export const RateChangeTool: FC<RateChangeToolProps> = ({
  loanGbp,
  annualRatePct,
  termYears,
  deltaPct: controlledDeltaPct,
  mortgageType = "repayment",
  fixEndDate = null,
  currentMonthlyPaymentGbp = null,
  mode = "new-loan",
  referenceDate = new Date(),
  onLoanChange,
  onRateChange,
  onDeltaChange,
}) => {
  const { formatCurrency } = useFormatCurrency();

  const [localLoan, setLocalLoan] = useState<number | null>(loanGbp);
  const [localRate, setLocalRate] = useState<number | null>(annualRatePct);
  const [localDelta, setLocalDelta] = useState<number>(
    controlledDeltaPct ?? DEFAULT_RATE_CHANGE_DELTA_PCT,
  );

  useEffect(() => {
    setLocalLoan(loanGbp);
  }, [loanGbp]);

  useEffect(() => {
    setLocalRate(annualRatePct);
  }, [annualRatePct]);

  useEffect(() => {
    if (controlledDeltaPct !== undefined) {
      setLocalDelta(controlledDeltaPct);
    }
  }, [controlledDeltaPct]);

  const effectiveLoan = onLoanChange ? loanGbp : localLoan;
  const effectiveRate = onRateChange ? annualRatePct : localRate;
  const effectiveDelta =
    onDeltaChange && controlledDeltaPct !== undefined ? controlledDeltaPct : localDelta;

  const setLoan = (value: number | null) => {
    setLocalLoan(value);
    onLoanChange?.(value);
  };
  const setRate = (value: number | null) => {
    setLocalRate(value);
    onRateChange?.(value);
  };
  const setDelta = (value: number) => {
    setLocalDelta(value);
    onDeltaChange?.(value);
  };

  const fixFact = useMemo(
    () => rateChangeFixEnd(fixEndDate, referenceDate),
    [fixEndDate, referenceDate],
  );

  // The comparison (from the balance at a future fix end when there is one), its rounding and the
  // fix end's month are the engine's; null until loan, rate and (for repayment) term are known.
  // The engine's `view.note` and `view.deltaUnit` make the same choices as the note and unit
  // below, which stay written out here because `mortgageCopyParity.test.tsx` pins these lines.
  const view = useMemo(
    () =>
      rateChangeView({
        loanGbp: effectiveLoan,
        annualRatePct: effectiveRate,
        termYears,
        deltaPct: effectiveDelta,
        mortgageType,
        fixEnd: fixFact,
        currentMonthlyPaymentGbp,
      }),
    [
      effectiveLoan,
      effectiveRate,
      termYears,
      effectiveDelta,
      mortgageType,
      fixFact,
      currentMonthlyPaymentGbp,
    ],
  );
  const { calculation } = view;
  const hasValidInputs = calculation !== null;

  const deltaUnit = effectiveDelta === 1 ? "point" : "points";
  const loanSliderMax = Math.max(500_000, Math.ceil((effectiveLoan ?? 200_000) / 50_000) * 100_000);

  const controls = (
    <div className={controlsColumn()}>
      {mode === "new-loan" ? (
        <>
          <SliderField
            format="currency"
            label="Loan amount"
            max={loanSliderMax}
            min={0}
            step={5000}
            value={effectiveLoan}
            onChange={(v) => setLoan(v)}
            onClear={() => setLoan(null)}
          />
          <SliderField
            format="percent"
            fractionDigits={2}
            label="Interest rate"
            max={RATE_CHANGE_LIMITS.ratePct.max}
            min={RATE_CHANGE_LIMITS.ratePct.min}
            step={RATE_CHANGE_LIMITS.ratePct.step}
            value={effectiveRate}
            onChange={(v) => setRate(v)}
            onClear={() => setRate(null)}
          />
        </>
      ) : hasValidInputs && effectiveLoan !== null && effectiveRate !== null ? (
        <p className={basisText}>
          Starting from {formatCurrency(effectiveLoan)} at {rateFormat.format(effectiveRate)}%
          {fixFact && !fixFact.ended && formatMonthYear(fixFact.date)
            ? `, fixed until ${formatMonthYear(fixFact.date)}`
            : ""}
          .
        </p>
      ) : null}

      <SliderField
        format="percent"
        fractionDigits={2}
        helperText="Shows payments if rates rise or fall by this amount."
        label="Rate change, in percentage points"
        max={RATE_CHANGE_LIMITS.deltaPct.max}
        min={RATE_CHANGE_LIMITS.deltaPct.min}
        step={RATE_CHANGE_LIMITS.deltaPct.step}
        value={effectiveDelta}
        onChange={(v) => setDelta(v)}
      />
    </div>
  );

  const rates = calculation?.rates;
  const shown = calculation?.shown;
  const noteText =
    calculation?.fixEndLabel && calculation.balanceAtFixEndGbp !== null
      ? `Starting from your estimated balance of ${formatCurrency(Math.round(calculation.balanceAtFixEndGbp))} when your fixed rate ends in ${calculation.fixEndLabel}.`
      : hasValidInputs && termYears !== null && termYears > 0
        ? `Over ${rateFormat.format(termYears)} years, ${mortgageType === "interest-only" ? "interest-only" : "repayment"}.`
        : undefined;

  return (
    <SimulatorSplitLayout
      controls={controls}
      controlsSpan={5}
      content={
        <div className={outcomeColumn()}>
          <ResultBlock
            emptyPrompt="Add a loan amount, interest rate and term to see how rate changes affect the payment."
            figure={shown ? formatCurrency(shown.base) : null}
            id="rate-change-result"
            label={
              rates ? `Payment at ${rateFormat.format(rates.baseRatePct)}%` : "Monthly payment"
            }
            note={noteText}
          />
          {rates && shown ? (
            <dl
              className={comparisonList}
              data-testid="rate-change-comparisons"
              id="rate-change-comparisons"
            >
              <div className={comparisonRow}>
                <dt className={comparisonLabel}>
                  Payment at {rateFormat.format(rates.higherRatePct)}%,{" "}
                  {rateFormat.format(rates.deltaPct)} {deltaUnit} higher
                </dt>
                <dd className={comparisonValue}>
                  {formatCurrency(shown.higher)} (+
                  {formatCurrency(shown.higherChange)})
                </dd>
              </div>
              <div className={comparisonRow}>
                <dt className={comparisonLabel}>
                  Payment at {rateFormat.format(rates.lowerRatePct)}%,{" "}
                  {rateFormat.format(rates.deltaPct)} {deltaUnit} lower
                </dt>
                <dd className={comparisonValue}>
                  {formatCurrency(shown.lower)} (
                  {shown.lowerSame
                    ? formatCurrency(0)
                    : `\u2212${formatCurrency(shown.lowerChange)}`}
                  )
                </dd>
              </div>
            </dl>
          ) : null}
        </div>
      }
    />
  );
};
