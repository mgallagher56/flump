import {
  higherLabel,
  higherValue,
  lowerLabel,
  lowerValue,
  paymentAt,
  RATE_CHANGE,
  rateChangeBasis,
  rateChangeNote,
} from "@flump/copy/mortgage";
import { RATE_NEW_LOAN } from "@flump/copy/mortgageEstimates";
import {
  DEFAULT_RATE_CHANGE_DELTA_PCT,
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

  const loanSliderMax = Math.max(500_000, Math.ceil((effectiveLoan ?? 200_000) / 50_000) * 100_000);

  const controls = (
    <div className={controlsColumn()}>
      {mode === "new-loan" ? (
        <>
          <SliderField
            format="currency"
            label={RATE_NEW_LOAN.loan}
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
            label={RATE_NEW_LOAN.rate}
            max={RATE_CHANGE_LIMITS.ratePct.max}
            min={RATE_CHANGE_LIMITS.ratePct.min}
            step={RATE_CHANGE_LIMITS.ratePct.step}
            value={effectiveRate}
            onChange={(v) => setRate(v)}
            onClear={() => setRate(null)}
          />
        </>
      ) : hasValidInputs && effectiveLoan !== null && effectiveRate !== null ? (
        <p className={basisText}>{rateChangeBasis(effectiveLoan, effectiveRate, fixFact)}</p>
      ) : null}

      <SliderField
        format="percent"
        fractionDigits={2}
        helperText={RATE_CHANGE.deltaHint}
        label={RATE_CHANGE.delta}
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
  const noteText = calculation
    ? rateChangeNote({
        fixEndDate: calculation.fixEndDate,
        balanceAtFixEnd: calculation.balanceAtFixEndGbp,
        termYears,
        interestOnly: mortgageType === "interest-only",
      })
    : undefined;

  return (
    <SimulatorSplitLayout
      controls={controls}
      controlsSpan={5}
      content={
        <div className={outcomeColumn()}>
          <ResultBlock
            emptyPrompt={RATE_CHANGE.emptyPrompt}
            figure={shown ? formatCurrency(shown.base) : null}
            id="rate-change-result"
            label={rates ? paymentAt(rates.baseRatePct) : RATE_CHANGE.monthlyPayment}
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
                  {higherLabel(rates.higherRatePct, rates.deltaPct)}
                </dt>
                <dd className={comparisonValue}>{higherValue(shown.higher, shown.higherChange)}</dd>
              </div>
              <div className={comparisonRow}>
                <dt className={comparisonLabel}>
                  {lowerLabel(rates.lowerRatePct, rates.deltaPct)}
                </dt>
                <dd className={comparisonValue}>
                  {lowerValue(shown.lower, shown.lowerChange, shown.lowerSame)}
                </dd>
              </div>
            </dl>
          ) : null}
        </div>
      }
    />
  );
};
