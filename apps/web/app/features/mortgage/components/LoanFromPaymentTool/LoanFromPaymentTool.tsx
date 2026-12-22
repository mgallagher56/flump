import {
  bandHelper,
  DEPOSIT,
  depositLabel,
  depositValue,
  PAYMENT,
  paymentNote,
  staleNotice as staleRatesNotice,
} from "@flump/copy/mortgageEstimates";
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
  DisclosurePanel,
  controlProps,
  FormField,
  Icon,
  ResultBlock,
  SimulatorSplitLayout,
  SliderField,
} from "@repo/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useId, useMemo, useState } from "react";
import type { FC } from "react";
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
const PAYMENT_SLIDER_MAX = 10_000;
const PAYMENT_SLIDER_BANDS = [
  { upTo: 2000, step: 25 },
  { upTo: PAYMENT_SLIDER_MAX, step: 100 },
] as const;

const PROMPTS: Record<LoanFromPaymentPrompt, string> = {
  payment: PAYMENT.promptPayment,
  "above-90": PAYMENT.promptAbove90,
  "rate-or-deposit": PAYMENT.promptRateOrDeposit,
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
  const depositPanelId = useId();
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
      ? bandHelper(matchedBand.lowAnnualRatePct, matchedBand.highAnnualRatePct, rateTableMonth)
      : view.rateHelper === "above-90"
        ? PAYMENT.above90
        : PAYMENT.oneRate;

  const figureText = view.figure ? estimateSpanText(view.figure, wholePoundsText) : null;

  const row = view.depositRow;
  const depositRow: { label: string; value: string } | undefined = row
    ? {
        label: depositLabel(row.depositGbp),
        value: depositValue(row),
      }
    : undefined;

  const emptyPrompt = PROMPTS[view.prompt];

  const controls = (
    <div className={controlsColumn()}>
      <SliderField
        format="currency"
        label={PAYMENT.payment}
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
          label={PAYMENT.rate}
          max={LOAN_FROM_PAYMENT_LIMITS.ratePct.max}
          min={LOAN_FROM_PAYMENT_LIMITS.ratePct.min}
          step={LOAN_FROM_PAYMENT_LIMITS.ratePct.step}
          value={annualRatePct}
          onChange={(v) => onAnnualRateChange(v)}
          onClear={() => onAnnualRateChange(null)}
        />
        {view.showsStaleNotice ? (
          <p className={staleNotice} data-testid="stale-rate-notice" id="stale-rate-notice">
            {staleRatesNotice(rateTableMonth)}
          </p>
        ) : null}
      </div>

      <SliderField
        format="number"
        fractionDigits={view.termFractionDigits}
        label={PAYMENT.term}
        max={LOAN_FROM_PAYMENT_LIMITS.termYears.max}
        min={LOAN_FROM_PAYMENT_LIMITS.termYears.min}
        step={LOAN_FROM_PAYMENT_LIMITS.termYears.step}
        unitSuffix={` ${PAYMENT.termUnit}`}
        value={termYears}
        onChange={(v) => onTermYearsChange(v)}
      />

      <div className={depositToggleRow}>
        <Button
          aria-controls={depositOpen ? depositPanelId : undefined}
          aria-expanded={depositOpen}
          size="sm"
          variant="outline"
          onClick={() => setDepositOpen((prev) => !prev)}
        >
          {DEPOSIT.drawer}
          <Icon aria-hidden icon={depositOpen ? ChevronUp : ChevronDown} size="sm" />
        </Button>

        <DisclosurePanel className={depositPanel} gap="3" id={depositPanelId} open={depositOpen}>
          <FormField label={DEPOSIT.deposit}>
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                placeholder="0"
                value={depositGbp}
                onValueChange={onDepositChange}
              />
            )}
          </FormField>
          <FormField hint={DEPOSIT.buyingCostsHint} label={DEPOSIT.buyingCosts}>
            {(field) => (
              <CurrencyInput
                {...controlProps(field)}
                placeholder="0"
                value={buyingCostsGbp}
                onValueChange={onBuyingCostsChange}
              />
            )}
          </FormField>
        </DisclosurePanel>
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
          label={PAYMENT.result}
          note={figureText ? paymentNote(termYears) : undefined}
          row={depositRow}
        />
      }
    />
  );
};
