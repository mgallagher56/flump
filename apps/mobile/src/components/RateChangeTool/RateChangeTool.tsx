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
import { RATE_NEW_LOAN } from "@flump/copy/mortgage";
import { resultAnnouncement } from "@flump/copy/mortgageEstimates";
import { roundRateChange, selectRateChange } from "@flump/finance-engine/mortgage";
import type { FixedRateEndFact, RepaymentType } from "@flump/finance-engine/mortgage";
import { RATE_CHANGE_LIMITS, rateChangeView } from "@flump/finance-engine/mortgage-estimates";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { formatWholePounds } from "../Money/Money";
import { PercentInput } from "../PercentInput/PercentInput";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { Text } from "../Text/Text";
import { ToolInputs, unreadableError, useUnreadable } from "../ToolInputs/ToolInputs";
import { ToolOutcome } from "../ToolOutcome/ToolOutcome";
import { createStyles } from "./RateChangeTool.styles";

/**
 * Web's two modes: "saved-mortgage" starts from the saved balance and rate and says so (the
 * Mortgage screen, S11); "new-loan" asks for the loan and rate (Mortgage estimates, S22).
 */
type RateChangeMode = "saved-mortgage" | "new-loan";

export interface RateChangeToolProps {
  mode: RateChangeMode;
  /** The loan the comparison starts from, or null while unknown. */
  loanGbp: number | null;
  /** Its rate, or null while unknown. */
  annualRatePct: number | null;
  /** Years left, or null while unknown. */
  termYears: number | null;
  /** The rate change in points, or null while blank (the Mortgage screen's field can be blank). */
  deltaPct: number | null;
  /**
   * Called with the typed change. In the new-loan mode it is held inside the engine's 0.25 to 5,
   * and a cleared field keeps the change held, as web's slider can never be blank.
   */
  onDeltaChange: (deltaPct: number | null) => void;
  /** New-loan mode: called with the typed loan, or null while blank. */
  onLoanChange?: (loanGbp: number | null) => void;
  /** New-loan mode: called with the typed rate inside the engine's 0% to 12%, or null while blank. */
  onRateChange?: (annualRatePct: number | null) => void;
  /** Defaults to repayment. */
  mortgageType?: RepaymentType;
  /** The fixed rate end the comparison starts from (saved mortgage), or null. */
  fixEnd?: FixedRateEndFact | null;
  /** The saved payment, while the figures are still the saved ones (saved mortgage), or null. */
  currentMonthlyPaymentGbp?: number | null;
  /** Defaults to "rate-change". */
  testID?: string;
}

/** A typed amount: blank, or any amount from £0, as web's `CurrencyInput`. */
const POUNDS = { min: 0, max: Number.POSITIVE_INFINITY, step: 1 } as const;

/**
 * "Rate change" on Mortgage and "If rates change" on Mortgage estimates, web's `RateChangeTool`
 * with typed fields in place of sliders: the payment now and the payment with the rate a number of
 * points higher and lower. Every figure, rounding and note is the engine's (`selectRateChange`,
 * `roundRateChange`, `rateChangeView`); it reads and writes scenario state only, never saved data.
 * The saved-mortgage mode is S11's panel as it was inside `MortgageWhatIf`. On a wide page either
 * mode puts its inputs in 5 twelfths beside the payments, as web's (`controlsSpan={5}`).
 */
export function RateChangeTool(props: RateChangeToolProps) {
  return props.mode === "new-loan" ? <NewLoan {...props} /> : <SavedMortgage {...props} />;
}

function SavedMortgage({
  loanGbp: loan,
  annualRatePct: rate,
  termYears: term,
  deltaPct: delta,
  onDeltaChange,
  mortgageType = "repayment",
  fixEnd = null,
  currentMonthlyPaymentGbp: currentPayment = null,
  testID = "rate-change",
}: RateChangeToolProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const unreadable = useUnreadable({ delta });
  const points = delta !== null && delta > 0 ? delta : null;
  const change = useMemo(
    () =>
      selectRateChange({
        loanGbp: loan,
        annualRatePct: rate,
        termYears: term,
        deltaPct: points ?? 0,
        mortgageType,
        fixEnd,
        currentMonthlyPaymentGbp: currentPayment,
      }),
    [loan, rate, term, points, mortgageType, fixEnd, currentPayment],
  );
  const shownFigures = change ? roundRateChange(change.rates) : null;
  const note = change
    ? rateChangeNote({
        fixEndDate: change.fixEndDate,
        balanceAtFixEnd: change.balanceAtFixEndGbp,
        termYears: term,
        interestOnly: mortgageType === "interest-only",
      })
    : undefined;
  // Web's `RateChangeTool` split: the basis and the change in 5 twelfths beside the payments in 7
  // on a wide page; stacked 12 apart, as before, anywhere else. One tree throughout.
  return (
    <SimulatorSplitLayout
      controls={
        <>
          {change && loan !== null && rate !== null ? (
            <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-basis`}>
              {rateChangeBasis(loan, rate, fixEnd)}
            </Text>
          ) : null}
          <FormField
            label={RATE_CHANGE.delta}
            hint={RATE_CHANGE.deltaHint}
            error={unreadable.has("delta") ? unreadableError("percent") : null}
          >
            <PercentInput
              value={delta}
              onValueChange={unreadable.read("delta", (value) => onDeltaChange(value))}
              accessibilityLabel={RATE_CHANGE.delta}
              accessibilityHint={RATE_CHANGE.deltaHint}
              testID={`${testID}-delta`}
            />
          </FormField>
        </>
      }
      results={
        change && shownFigures ? (
          <>
            <View
              accessible
              accessibilityLabel={[
                paymentAt(change.rates.baseRatePct),
                formatWholePounds(shownFigures.base),
                note,
              ]
                .filter(Boolean)
                .join(", ")}
              style={styles.result}
              testID={`${testID}-result`}
            >
              <Text textStyle="label.md" color="secondary">
                {paymentAt(change.rates.baseRatePct)}
              </Text>
              <Text textStyle="heading.md" tabular testID={`${testID}-base`}>
                {formatWholePounds(shownFigures.base)}
              </Text>
              {note ? (
                <Text textStyle="body.sm" color="secondary" tabular>
                  {note}
                </Text>
              ) : null}
            </View>
            {points !== null ? (
              <DataList
                rows={[
                  {
                    id: "higher",
                    label: higherLabel(change.rates.higherRatePct, change.rates.deltaPct),
                    figure: higherValue(shownFigures.higher, shownFigures.higherChange),
                  },
                  {
                    id: "lower",
                    label: lowerLabel(change.rates.lowerRatePct, change.rates.deltaPct),
                    figure: lowerValue(
                      shownFigures.lower,
                      shownFigures.lowerChange,
                      shownFigures.lowerSame,
                    ),
                  },
                ]}
                testID={`${testID}-comparisons`}
              />
            ) : null}
          </>
        ) : (
          <Text color="secondary" testID={`${testID}-empty`}>
            {RATE_CHANGE.emptyPrompt}
          </Text>
        )
      }
      gap="3"
      testID={testID}
    />
  );
}

function NewLoan({
  loanGbp,
  annualRatePct,
  termYears,
  deltaPct,
  onDeltaChange,
  onLoanChange,
  onRateChange,
  mortgageType = "repayment",
  testID = "rate-change",
}: RateChangeToolProps) {
  // The engine's view with web's new-loan inputs: no fix end and no saved payment.
  const view = useMemo(
    () =>
      rateChangeView({
        loanGbp,
        annualRatePct,
        termYears,
        deltaPct: deltaPct ?? 0,
        mortgageType,
        fixEnd: null,
        currentMonthlyPaymentGbp: null,
      }),
    [loanGbp, annualRatePct, termYears, deltaPct, mortgageType],
  );
  const { calculation } = view;
  const label = calculation ? paymentAt(calculation.rates.baseRatePct) : RATE_CHANGE.monthlyPayment;
  const figure = calculation ? formatWholePounds(calculation.shown.base) : null;
  const note = calculation
    ? rateChangeNote({
        fixEndDate: null,
        balanceAtFixEnd: null,
        termYears,
        interestOnly: mortgageType === "interest-only",
      })
    : undefined;
  // Web's `RateChangeTool` split on a wide page: the loan, rate and change in 5 twelfths, then the
  // payments in 7. Stacked, the payments come first, 16 above the inputs, as before (S22).
  return (
    <SimulatorSplitLayout
      controls={
        <ToolInputs
          fields={[
            {
              key: "loanGbp",
              label: RATE_NEW_LOAN.loan,
              kind: "money",
              limit: POUNDS,
              value: loanGbp,
              // A cleared field falls back to the screen's loan or rate: shown once typing ends.
              keepTextWhileFocused: true,
            },
            {
              key: "annualRatePct",
              label: RATE_NEW_LOAN.rate,
              kind: "percent",
              limit: RATE_CHANGE_LIMITS.ratePct,
              value: annualRatePct,
              keepTextWhileFocused: true,
            },
            {
              key: "deltaPct",
              label: RATE_CHANGE.delta,
              hint: RATE_CHANGE.deltaHint,
              kind: "percent",
              limit: RATE_CHANGE_LIMITS.deltaPct,
              value: deltaPct,
            },
          ]}
          onChange={(key, value) => {
            if (key === "loanGbp") {
              onLoanChange?.(value);
            } else if (key === "annualRatePct") {
              onRateChange?.(value);
            } else if (value !== null) {
              onDeltaChange(value);
            }
          }}
          testID={`${testID}-inputs`}
        />
      }
      results={
        <ToolOutcome
          headline={{
            label,
            value: { kind: "text", text: figure ?? RATE_CHANGE.emptyPrompt },
            caption: note,
          }}
          supporting={
            calculation
              ? [
                  {
                    label: higherLabel(calculation.rates.higherRatePct, calculation.rates.deltaPct),
                    value: {
                      kind: "text",
                      text: higherValue(calculation.shown.higher, calculation.shown.higherChange),
                    },
                  },
                  {
                    label: lowerLabel(calculation.rates.lowerRatePct, calculation.rates.deltaPct),
                    value: {
                      kind: "text",
                      text: lowerValue(
                        calculation.shown.lower,
                        calculation.shown.lowerChange,
                        calculation.shown.lowerSame,
                      ),
                    },
                  },
                ]
              : []
          }
          announcement={figure ? resultAnnouncement(label, figure) : undefined}
          testID={`${testID}-outcome`}
        />
      }
      stackedOrder="results-first"
      testID={testID}
    />
  );
}
