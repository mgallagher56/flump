import {
  DEPOSIT,
  depositLabel,
  depositValue,
  INCOME,
  incomeNote,
} from "@flump/copy/mortgageEstimates";
import {
  depositDrawerStartsOpen,
  estimateSpanText,
  incomeMultipleFallback,
  incomeMultipleView,
  readIncomeMultiple,
} from "@flump/finance-engine/mortgage-estimates";
import type { PropertyPriceTaxAnswers } from "@flump/finance-engine/mortgage-estimates";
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
  TextInput,
} from "@repo/ui";
import { ChevronDown, ChevronUp } from "lucide-react";
import { useEffect, useId, useMemo, useState } from "react";
import type { FC } from "react";
import { wholePoundsText } from "~/utils/roundEstimate";
import {
  controlsColumn,
  depositPanel,
  depositToggleRow,
  multipleGroup,
  multipleHint,
  multipleInputWrap,
  multipleLabel,
  multipleRow,
  multipleSeparator,
} from "./IncomeMultipleTool.styles";

export interface IncomeMultipleToolProps {
  primaryAnnualIncomeGbp: number | null;
  secondAnnualIncomeGbp: number | null;
  lowMultiple: number;
  highMultiple: number;
  depositGbp: number | null;
  buyingCostsGbp: number | null;
  onPrimaryIncomeChange: (value: number | null) => void;
  onSecondIncomeChange: (value: number | null) => void;
  onLowMultipleChange: (value: number) => void;
  onHighMultipleChange: (value: number) => void;
  onDepositChange: (value: number | null) => void;
  onBuyingCostsChange: (value: number | null) => void;
  /**
   * Where the property is and who is buying, once answered in the stamp duty section. The engine
   * then takes the estimated tax off the deposit with other buying costs (E39 S1c).
   */
  propertyTax?: PropertyPriceTaxAnswers | null;
}

/**
 * Estimates a borrowing range from yearly income before tax, optional second income, and an
 * editable low/high income multiple range (default 4 to 4.5) (E39 sections 4a, 6, 10a MA2).
 */
export const IncomeMultipleTool: FC<IncomeMultipleToolProps> = ({
  primaryAnnualIncomeGbp,
  secondAnnualIncomeGbp,
  lowMultiple,
  highMultiple,
  depositGbp,
  buyingCostsGbp,
  onPrimaryIncomeChange,
  onSecondIncomeChange,
  onLowMultipleChange,
  onHighMultipleChange,
  onDepositChange,
  onBuyingCostsChange,
  propertyTax = null,
}) => {
  const hintId = useId();
  const depositPanelId = useId();
  const [depositOpen, setDepositOpen] = useState(() =>
    depositDrawerStartsOpen(depositGbp, buyingCostsGbp),
  );

  const [lowText, setLowText] = useState(String(lowMultiple));
  const [highText, setHighText] = useState(String(highMultiple));

  useEffect(() => {
    setLowText(String(lowMultiple));
  }, [lowMultiple]);

  useEffect(() => {
    setHighText(String(highMultiple));
  }, [highMultiple]);

  const view = useMemo(
    () =>
      incomeMultipleView({
        primaryAnnualIncomeGbp,
        secondAnnualIncomeGbp,
        lowMultiple,
        highMultiple,
        depositGbp,
        buyingCostsGbp,
        propertyTax,
      }),
    [
      primaryAnnualIncomeGbp,
      secondAnnualIncomeGbp,
      lowMultiple,
      highMultiple,
      depositGbp,
      buyingCostsGbp,
      propertyTax,
    ],
  );

  const incomeMax = Math.max(
    150_000,
    Math.ceil((primaryAnnualIncomeGbp ?? 50_000) / 25_000) * 50_000,
  );
  const secondIncomeMax = Math.max(
    150_000,
    Math.ceil((secondAnnualIncomeGbp ?? 50_000) / 25_000) * 50_000,
  );

  const commitMultiple = (
    raw: string,
    fallback: number,
    onCommit: (v: number) => void,
    resetText: (t: string) => void,
  ) => {
    const parsed = readIncomeMultiple(raw);
    if (parsed !== null) {
      onCommit(parsed);
      resetText(String(parsed));
    } else {
      resetText(String(fallback));
    }
  };

  const figureText = view.figure ? estimateSpanText(view.figure, wholePoundsText) : null;

  const row = view.depositRow;
  const depositRow: { label: string; value: string } | undefined =
    row?.loanToValuePct.kind === "range"
      ? {
          label: depositLabel(row.depositGbp),
          value: depositValue(row),
        }
      : undefined;

  const controls = (
    <div className={controlsColumn()}>
      <SliderField
        format="currency"
        label={INCOME.primary}
        max={incomeMax}
        min={0}
        step={1000}
        value={primaryAnnualIncomeGbp}
        onChange={(v) => onPrimaryIncomeChange(v)}
        onClear={() => onPrimaryIncomeChange(null)}
      />

      <SliderField
        format="currency"
        label={INCOME.second}
        max={secondIncomeMax}
        min={0}
        step={1000}
        value={secondAnnualIncomeGbp}
        onChange={(v) => onSecondIncomeChange(v)}
        onClear={() => onSecondIncomeChange(null)}
      />

      <div className={multipleGroup}>
        <span className={multipleLabel}>{INCOME.multiples}</span>
        <div className={multipleRow}>
          <div className={multipleInputWrap}>
            <TextInput
              aria-describedby={hintId}
              aria-label={INCOME.low}
              inputMode="decimal"
              value={lowText}
              onBlur={() =>
                commitMultiple(
                  lowText,
                  incomeMultipleFallback(lowMultiple, "low"),
                  onLowMultipleChange,
                  setLowText,
                )
              }
              onChange={(e) => {
                setLowText(e.target.value);
                const parsed = readIncomeMultiple(e.target.value);
                if (parsed !== null) {
                  onLowMultipleChange(parsed);
                }
              }}
            />
          </div>
          <span className={multipleSeparator}>to</span>
          <div className={multipleInputWrap}>
            <TextInput
              aria-describedby={hintId}
              aria-label={INCOME.high}
              inputMode="decimal"
              value={highText}
              onBlur={() =>
                commitMultiple(
                  highText,
                  incomeMultipleFallback(highMultiple, "high"),
                  onHighMultipleChange,
                  setHighText,
                )
              }
              onChange={(e) => {
                setHighText(e.target.value);
                const parsed = readIncomeMultiple(e.target.value);
                if (parsed !== null) {
                  onHighMultipleChange(parsed);
                }
              }}
            />
          </div>
        </div>
        <p className={multipleHint} id={hintId}>
          {INCOME.hint}
        </p>
      </div>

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
          emptyPrompt={INCOME.prompt}
          figure={figureText}
          id="income-multiple-result"
          label={INCOME.result}
          note={
            view.note
              ? incomeNote(view.note.incomeGbp, view.note.lowMultiple, view.note.highMultiple)
              : undefined
          }
          row={depositRow}
        />
      }
    />
  );
};
