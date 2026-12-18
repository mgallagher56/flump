import {
  depositDrawerStartsOpen,
  estimateSpanText,
  LOAN_FROM_PAYMENT_LIMITS,
  loanFromPaymentView,
  rateTableMonthLabel,
} from "@flump/finance-engine/mortgage-estimates";
import type {
  LoanFromPaymentPrompt,
  PropertyPriceTaxAnswers,
} from "@flump/finance-engine/mortgage-estimates";
import {
  Button,
  CurrencyInput,
  controlProps,
  FormField,
  Icon,
  ResultBlock,
  SimulatorSplitLayout,
  SliderField,
} from "@repo/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { useFormatCurrency } from "~/hooks/useFormatCurrency";
import { wholePoundsText } from "~/utils/roundEstimate";
import {
  controlsColumn,
  depositPanel,
  depositToggleRow,
  staleNotice,
} from "./LoanFromPaymentTool.styles";

export interface LoanFromPaymentToolProps {
  monthlyPaymentGbp: number | null;
  annualRatePct: number | null;
  termYears: number;
  depositGbp: number | null;
  buyingCostsGbp: number | null;
  onMonthlyPaymentChange: (value: number | null) => void;
  onAnnualRateChange: (value: number | null) => void;
  onTermYearsChange: (value: number) => void;
  onDepositChange: (value: number | null) => void;
  onBuyingCostsChange: (value: number | null) => void;
  /**
   * Where the property is and who is buying, once answered in the stamp duty section. The engine
   * then takes the estimated tax off the deposit with other buying costs (E39 S1c).
   */
  propertyTax?: PropertyPriceTaxAnswers | null;
  /** Injected date for deterministic stale-rate checks in tests and stories. */
  referenceDate?: Date;
}

/**
 * A fixed range. The top must never follow the value: a top of twice the value kept the thumb at
 * halfway however far it was dragged, while the value (and the loan estimate) grew without limit.
 */
export const PAYMENT_SLIDER_MAX = 10_000;
export const PAYMENT_SLIDER_BANDS = [
  { upTo: 2000, step: 25 },
  { upTo: PAYMENT_SLIDER_MAX, step: 100 },
] as const;

const rateFormat = new Intl.NumberFormat("en-GB", { maximumFractionDigits: 2 });

const PROMPTS: Record<LoanFromPaymentPrompt, string> = {
  payment: "Enter a monthly payment to see an estimated loan.",
  "above-90": "No default rate above 90% loan to value. Enter an interest rate.",
  "rate-or-deposit": "Enter an interest rate or add a deposit to see an estimated loan.",
};

/**
 * Estimates a repayment loan size from a monthly payment, interest rate (or the dated LTV
 * default band when a deposit is given), and term in years (E39 sections 4a, 5, 6, 10a MA5).
 */
export const LoanFromPaymentTool: FC<LoanFromPaymentToolProps> = ({
  monthlyPaymentGbp,
  annualRatePct,
  termYears,
  depositGbp,
  buyingCostsGbp,
  onMonthlyPaymentChange,
  onAnnualRateChange,
  onTermYearsChange,
  onDepositChange,
  onBuyingCostsChange,
  propertyTax = null,
  referenceDate = new Date(),
}) => {
  const { formatCurrency } = useFormatCurrency();
  const [depositOpen, setDepositOpen] = useState(() =>
    depositDrawerStartsOpen(depositGbp, buyingCostsGbp),
  );

  const view = useMemo(
    () =>
      loanFromPaymentView({
        monthlyPaymentGbp,
        annualRatePct,
        termYears,
        depositGbp,
        buyingCostsGbp,
        propertyTax,
        referenceDate,
      }),
    [
      monthlyPaymentGbp,
      termYears,
      annualRatePct,
      depositGbp,
      buyingCostsGbp,
      propertyTax,
      referenceDate,
    ],
  );

  const rateTableMonth = rateTableMonthLabel();
  const matchedBand = view.band;
  const rateHelperText =
    view.rateHelper === "band" && matchedBand
      ? `Using ${rateFormat.format(matchedBand.lowAnnualRatePct)}% to ${rateFormat.format(matchedBand.highAnnualRatePct)}%. Assumption: rates seen in ${rateTableMonth} for this loan to value. You can change it.`
      : view.rateHelper === "above-90"
        ? "No default rate above 90% loan to value. Enter an interest rate."
        : "Assumption: one rate for the whole term.";

  const figureText = view.figure ? estimateSpanText(view.figure, wholePoundsText) : null;

  const row = view.depositRow;
  const depositRow: { label: string; value: string } | undefined = row
    ? {
        label: `With a ${formatCurrency(row.depositGbp)} deposit`,
        value:
          row.loanToValuePct.kind === "one"
            ? `Property price ${estimateSpanText(row.propertyPrice, wholePoundsText)}, loan to value ${row.loanToValuePct.value}%`
            : `Property price ${estimateSpanText(row.propertyPrice, wholePoundsText)}, loan to value ${row.loanToValuePct.low}% to ${row.loanToValuePct.high}%`,
      }
    : undefined;

  const emptyPrompt = PROMPTS[view.prompt];

  const controls = (
    <div className={controlsColumn()}>
      <SliderField
        format="currency"
        label="Monthly payment"
        bands={PAYMENT_SLIDER_BANDS}
        max={PAYMENT_SLIDER_MAX}
        min={0}
        value={monthlyPaymentGbp}
        onChange={(v) => onMonthlyPaymentChange(v)}
        onClear={() => onMonthlyPaymentChange(null)}
      />

      <div>
        <SliderField
          format="percent"
          fractionDigits={2}
          helperText={rateHelperText}
          label="Interest rate"
          max={LOAN_FROM_PAYMENT_LIMITS.ratePct.max}
          min={LOAN_FROM_PAYMENT_LIMITS.ratePct.min}
          step={LOAN_FROM_PAYMENT_LIMITS.ratePct.step}
          value={annualRatePct}
          onChange={(v) => onAnnualRateChange(v)}
          onClear={() => onAnnualRateChange(null)}
        />
        {view.showsStaleNotice ? (
          <p className={staleNotice} data-testid="stale-rate-notice" id="stale-rate-notice">
            These rates are from {rateTableMonth}, more than six months ago. You can type a current
            rate.
          </p>
        ) : null}
      </div>

      <SliderField
        format="number"
        fractionDigits={view.termFractionDigits}
        label="Term in years"
        max={LOAN_FROM_PAYMENT_LIMITS.termYears.max}
        min={LOAN_FROM_PAYMENT_LIMITS.termYears.min}
        step={LOAN_FROM_PAYMENT_LIMITS.termYears.step}
        unitSuffix=" years"
        value={termYears}
        onChange={(v) => onTermYearsChange(v)}
      />

      <div className={depositToggleRow}>
        <Button
          aria-expanded={depositOpen}
          size="sm"
          variant="outline"
          onClick={() => setDepositOpen((prev) => !prev)}
        >
          Deposit and buying costs
          <Icon aria-hidden icon={depositOpen ? ChevronUp : ChevronDown} size="sm" />
        </Button>

        {depositOpen ? (
          <div className={depositPanel}>
            <FormField label="Deposit">
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  placeholder="0"
                  value={depositGbp}
                  onValueChange={onDepositChange}
                />
              )}
            </FormField>
            <FormField
              hint="Taken off your deposit, with any stamp duty estimate, before working out property price and loan to value."
              label="Other buying costs"
            >
              {(field) => (
                <CurrencyInput
                  {...controlProps(field)}
                  placeholder="0"
                  value={buyingCostsGbp}
                  onValueChange={onBuyingCostsChange}
                />
              )}
            </FormField>
          </div>
        ) : null}
      </div>
    </div>
  );

  return (
    <SimulatorSplitLayout
      controls={controls}
      controlsSpan={5}
      content={
        <ResultBlock
          emptyPrompt={emptyPrompt}
          figure={figureText}
          id="loan-from-payment-result"
          label="Estimated loan for this payment"
          note={
            figureText
              ? `Repayment mortgage over ${rateFormat.format(termYears)} years, one rate for the whole term, no fees.`
              : undefined
          }
          row={depositRow}
        />
      }
    />
  );
};
