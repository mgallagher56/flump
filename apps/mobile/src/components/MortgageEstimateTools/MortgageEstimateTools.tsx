import {
  bandHelper,
  DEPOSIT,
  depositLabel,
  depositValue,
  INCOME,
  incomeNote,
  PAYMENT,
  paymentNote,
  resultAnnouncement,
  spanText,
  staleNotice,
  ZONE,
} from "@flump/copy/mortgageEstimates";
import {
  depositDrawerStartsOpen,
  INCOME_MULTIPLE_LIMITS,
  incomeMultipleView,
  LOAN_FROM_PAYMENT_LIMITS,
  loanFromPaymentView,
  rateTableMonthLabel,
} from "@flump/finance-engine/mortgage-estimates";
import type {
  LoanFromPaymentPrompt,
  LoanFromPaymentView,
  MortgageEstimatesScenario,
  MortgageEstimateTool,
  PropertyPriceTaxAnswers,
} from "@flump/finance-engine/mortgage-estimates";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { OptionList } from "../OptionList/OptionList";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { Text } from "../Text/Text";
import { ToolInputs } from "../ToolInputs/ToolInputs";
import { ToolOutcome } from "../ToolOutcome/ToolOutcome";
import type { ToolFigure } from "../ToolOutcome/ToolOutcome";
import { createStyles } from "./MortgageEstimateTools.styles";

/**
 * The two tools, in web's order. "If rates change" lives on Mortgage, with the real loan
 * (collapsible sections spec, choice F): the screen links to it instead.
 */
export type EstimateTool = Exclude<MortgageEstimateTool, "rate-change">;

const TOOLS = [
  { value: "from-payment", label: ZONE.fromPayment },
  { value: "from-income", label: ZONE.fromIncome },
] as const satisfies ReadonlyArray<{ value: EstimateTool; label: string }>;

/** The scenario values the two tools read and write. */
export type EstimateToolValues = Pick<
  MortgageEstimatesScenario,
  | "monthlyPaymentGbp"
  | "annualRatePct"
  | "termYears"
  | "depositGbp"
  | "buyingCostsGbp"
  | "primaryAnnualIncomeGbp"
  | "secondAnnualIncomeGbp"
  | "lowMultiple"
  | "highMultiple"
>;

export interface MortgageEstimateToolsProps {
  /** The zone's figures: where it starts until the person types. Never stored, never sent. */
  values: EstimateToolValues;
  onChange: <K extends keyof EstimateToolValues>(
    key: K,
    value: MortgageEstimatesScenario[K],
  ) => void;
  tool: EstimateTool;
  onToolChange: (tool: EstimateTool) => void;
  /**
   * Where the property is and who is buying, once answered in the stamp duty section (S22 PR C):
   * the engine then takes the estimated tax off the deposit. Null until then.
   */
  propertyTax?: PropertyPriceTaxAnswers | null;
  /** The day the rate table's age is measured from. */
  referenceDate: Date;
  /** Defaults to "estimate-tools". */
  testID?: string;
}

/** A typed amount: blank, or any amount from £0, as web's `CurrencyInput`. */
const POUNDS = { min: 0, max: Number.POSITIVE_INFINITY, step: 1 } as const;
/** An income multiple: two decimal places inside the engine's 0 to 10. */
const MULTIPLE = { ...INCOME_MULTIPLE_LIMITS, step: 0.01 } as const;

const PROMPTS: Record<LoanFromPaymentPrompt, string> = {
  payment: PAYMENT.promptPayment,
  "above-90": PAYMENT.promptAbove90,
  "rate-or-deposit": PAYMENT.promptRateOrDeposit,
};

/** The rate's helper line: the default band in use, no band above 90%, or one rate. */
function rateHelper(view: LoanFromPaymentView): string {
  if (view.rateHelper === "band" && view.band) {
    return bandHelper(
      view.band.lowAnnualRatePct,
      view.band.highAnnualRatePct,
      rateTableMonthLabel(),
    );
  }
  return view.rateHelper === "above-90" ? PAYMENT.above90 : PAYMENT.oneRate;
}

/**
 * "Estimate a mortgage"'s tools (E12 S22), web's `LoanFromPaymentTool` and `IncomeMultipleTool`
 * with typed fields in place of sliders: on a phone one column with the outcome above the inputs,
 * on a wide page the inputs in 5 twelfths beside the outcome, as web's
 * (`controlsSpan={5}`). Every figure, prompt, band, limit and row is the engine's
 * (`loanFromPaymentView`, `incomeMultipleView`); this lays them out and reads and writes scenario
 * state only, never saved data.
 */
export function MortgageEstimateTools({
  values,
  onChange,
  tool,
  onToolChange,
  propertyTax = null,
  referenceDate,
  testID = "estimate-tools",
}: MortgageEstimateToolsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <OptionList
        label={ZONE.tools}
        // Web names its tabs with aria-label only: read for the group, not shown.
        labelHidden
        options={TOOLS}
        value={tool}
        onChange={onToolChange}
        testID={`${testID}-tool`}
      />
      {tool === "from-payment" ? (
        <FromPayment
          values={values}
          onChange={onChange}
          propertyTax={propertyTax}
          referenceDate={referenceDate}
          testID={`${testID}-payment`}
        />
      ) : (
        <FromIncome
          values={values}
          onChange={onChange}
          propertyTax={propertyTax}
          testID={`${testID}-income`}
        />
      )}
    </View>
  );
}

type PanelProps = Pick<MortgageEstimateToolsProps, "values" | "onChange"> & {
  propertyTax: PropertyPriceTaxAnswers | null;
  testID: string;
};

function FromPayment({
  values,
  onChange,
  propertyTax,
  referenceDate,
  testID,
}: PanelProps & { referenceDate: Date }) {
  const { monthlyPaymentGbp, annualRatePct, termYears, depositGbp, buyingCostsGbp } = values;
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
      annualRatePct,
      termYears,
      depositGbp,
      buyingCostsGbp,
      propertyTax,
      referenceDate,
    ],
  );
  const figure = view.figure ? spanText(view.figure) : null;
  const row = view.depositRow;
  // Web's `LoanFromPaymentTool` split on a wide page: the inputs, rate notice and deposit drawer in
  // 5 twelfths, then the outcome in 7. Stacked, the outcome comes first, 16 above, as before.
  return (
    <SimulatorSplitLayout
      controls={
        <>
          <ToolInputs
            fields={[
              {
                key: "monthlyPaymentGbp",
                label: PAYMENT.payment,
                kind: "money",
                limit: POUNDS,
                value: monthlyPaymentGbp,
              },
              {
                key: "annualRatePct",
                label: PAYMENT.rate,
                hint: rateHelper(view),
                kind: "percent",
                limit: LOAN_FROM_PAYMENT_LIMITS.ratePct,
                value: annualRatePct,
              },
              {
                key: "termYears",
                label: PAYMENT.term,
                kind: "number",
                unit: PAYMENT.termUnit,
                limit: LOAN_FROM_PAYMENT_LIMITS.termYears,
                value: termYears,
              },
            ]}
            onChange={(key, value) => {
              if (key === "termYears") {
                // A cleared term keeps the last one, as web's slider can never be blank.
                if (value !== null) {
                  onChange("termYears", value);
                }
              } else {
                onChange(key, value);
              }
            }}
            testID={`${testID}-inputs`}
          />
          {view.showsStaleNotice ? (
            <Text textStyle="body.sm" color="secondary" testID={`${testID}-stale`}>
              {staleNotice(rateTableMonthLabel())}
            </Text>
          ) : null}
          <DepositDrawer values={values} onChange={onChange} testID={`${testID}-deposit`} />
        </>
      }
      results={
        <ToolOutcome
          headline={{
            label: PAYMENT.result,
            value: { kind: "text", text: figure ?? PROMPTS[view.prompt] },
            caption: figure ? paymentNote(termYears) : undefined,
          }}
          supporting={depositSupporting(row)}
          announcement={figure ? resultAnnouncement(PAYMENT.result, figure) : undefined}
          testID={`${testID}-outcome`}
        />
      }
      stackedOrder="results-first"
      testID={testID}
    />
  );
}

function FromIncome({ values, onChange, propertyTax, testID }: PanelProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const {
    primaryAnnualIncomeGbp,
    secondAnnualIncomeGbp,
    lowMultiple,
    highMultiple,
    depositGbp,
    buyingCostsGbp,
  } = values;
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
  const figure = view.figure ? spanText(view.figure) : null;
  // Web shows the income tool's deposit row only as a range.
  const row = view.depositRow?.loanToValuePct.kind === "range" ? view.depositRow : null;
  // Web's `IncomeMultipleTool` split on a wide page: the incomes, multiples and deposit drawer in 5
  // twelfths, then the outcome in 7. Stacked, the outcome comes first, 16 above, as before.
  return (
    <SimulatorSplitLayout
      controls={
        <>
          <ToolInputs
            fields={[
              {
                key: "primaryAnnualIncomeGbp",
                label: INCOME.primary,
                kind: "money",
                limit: POUNDS,
                value: primaryAnnualIncomeGbp,
              },
              {
                key: "secondAnnualIncomeGbp",
                label: INCOME.second,
                kind: "money",
                limit: POUNDS,
                value: secondAnnualIncomeGbp,
              },
            ]}
            onChange={onChange}
            testID={`${testID}-inputs`}
          />
          <View style={styles.multiples}>
            <Text textStyle="label.md">{INCOME.multiples}</Text>
            <ToolInputs
              fields={[
                {
                  key: "lowMultiple",
                  label: INCOME.low,
                  kind: "number",
                  limit: MULTIPLE,
                  value: lowMultiple,
                },
                {
                  key: "highMultiple",
                  label: INCOME.high,
                  kind: "number",
                  limit: MULTIPLE,
                  value: highMultiple,
                },
              ]}
              onChange={(key, value) => {
                // A cleared multiple keeps the one held, as web's field puts it back.
                if (value !== null) {
                  onChange(key, value);
                }
              }}
              testID={`${testID}-multiples`}
            />
            <Text textStyle="body.sm" color="secondary">
              {INCOME.hint}
            </Text>
          </View>
          <DepositDrawer values={values} onChange={onChange} testID={`${testID}-deposit`} />
        </>
      }
      results={
        <ToolOutcome
          headline={{
            label: INCOME.result,
            value: { kind: "text", text: figure ?? INCOME.prompt },
            caption: view.note
              ? incomeNote(view.note.incomeGbp, view.note.lowMultiple, view.note.highMultiple)
              : undefined,
          }}
          supporting={depositSupporting(row)}
          announcement={figure ? resultAnnouncement(INCOME.result, figure) : undefined}
          testID={`${testID}-outcome`}
        />
      }
      stackedOrder="results-first"
      testID={testID}
    />
  );
}

/** The deposit row under a loan figure, as one supporting line. */
const depositSupporting = (
  row: LoanFromPaymentView["depositRow"],
): readonly [] | readonly [ToolFigure] =>
  row
    ? [{ label: depositLabel(row.depositGbp), value: { kind: "text", text: depositValue(row) } }]
    : [];

/** "Deposit and buying costs": closed unless either already holds an amount (the engine's rule). */
function DepositDrawer({
  values,
  onChange,
  testID,
}: Pick<MortgageEstimateToolsProps, "values" | "onChange"> & { testID: string }) {
  return (
    <CollapsibleDrawer
      label={DEPOSIT.drawer}
      openLabel={DEPOSIT.drawer}
      initiallyOpen={depositDrawerStartsOpen(values.depositGbp, values.buyingCostsGbp)}
      testID={testID}
    >
      <ToolInputs
        fields={[
          {
            key: "depositGbp",
            label: DEPOSIT.deposit,
            kind: "money",
            limit: POUNDS,
            value: values.depositGbp,
          },
          {
            key: "buyingCostsGbp",
            label: DEPOSIT.buyingCosts,
            hint: DEPOSIT.buyingCostsHint,
            kind: "money",
            limit: POUNDS,
            value: values.buyingCostsGbp,
          },
        ]}
        onChange={onChange}
        testID={`${testID}-inputs`}
      />
    </CollapsibleDrawer>
  );
}
