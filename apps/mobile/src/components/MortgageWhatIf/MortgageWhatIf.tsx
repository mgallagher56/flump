import {
  roundRateChange,
  selectOverpayment,
  selectRateChange,
} from "@flump/finance-engine/mortgage";
import type {
  FixedRateEndFact,
  MortgageScenarioValues,
  RepaymentType,
} from "@flump/finance-engine/mortgage";
import { useMemo } from "react";
import { View } from "react-native";
import { SHOW_DATA } from "../../copy/accounts";
import {
  higherLabel,
  higherValue,
  lowerLabel,
  lowerValue,
  OVERPAY,
  overpayEmptyPrompt,
  overpayNote,
  overpayOutcome,
  overpaySummary,
  overpayTableCaption,
  paymentAt,
  RATE_CHANGE,
  rateAssumption,
  rateChangeBasis,
  rateChangeNote,
  STARTING,
  ZONE,
} from "../../copy/mortgage";
import { useTheme } from "../../theme/ThemeProvider";
import { Button } from "../Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput";
import { DataList } from "../DataList";
import { FormField } from "../FormField";
import { InfoTip } from "../InfoTip";
import { formatWholePounds } from "../Money/Money";
import { OptionList } from "../OptionList";
import { PercentInput } from "../PercentInput";
import { Text } from "../Text";
import { WholeNumberInput } from "../WholeNumberInput";
import { createStyles } from "./MortgageWhatIf.styles";

export type MortgageTool = "overpayment" | "rate-change";

const TOOLS = [
  { value: "overpayment", label: ZONE.overpay },
  { value: "rate-change", label: ZONE.rateChange },
] as const;

export interface MortgageWhatIfProps {
  /** The zone's figures: the saved ones until the person types. */
  values: MortgageScenarioValues;
  /** The saved figures, for "Changed from your saved figure". */
  saved: MortgageScenarioValues;
  onChange: <K extends keyof MortgageScenarioValues>(key: K, value: number) => void;
  mortgageType: RepaymentType;
  /** The fixed rate end the rate change compares from, or null (buy to let, or none saved). */
  fixEnd: FixedRateEndFact | null;
  /** The saved payment, while the zone's balance, rate and term are still the saved ones. */
  currentPayment: number | null;
  tool: MortgageTool;
  onToolChange: (tool: MortgageTool) => void;
  /** The rate change in points, or null while blank. */
  delta: number | null;
  onDeltaChange: (delta: number | null) => void;
  /** Web's third tool, "Overpay or save": the app's own calculator since S14. */
  overpayOrSave: { label: string; accessibilityLabel?: string; onPress: () => void };
  /** The month the yearly table counts from. */
  today: Date;
  /** Defaults to "mortgage-what-if". */
  testID?: string;
}

/** A positive figure, or blank: a figure not yet given shows as an empty field, never 0. */
const shown = (value: number) => (value > 0 ? value : null);

/**
 * The mortgage what-if (E12 S11), web's tools with typed amounts in place of sliders and web's
 * yearly table and summary sentence in place of the chart: Overpay and Rate change, a link to
 * the "Overpay or save" calculator, and "Starting figures" one step away. Every figure is the
 * engine's (`selectOverpayment`, `selectRateChange`, `roundRateChange`); it reads and writes
 * scenario state only, never saved data.
 */
export function MortgageWhatIf({
  values,
  saved,
  onChange,
  mortgageType,
  fixEnd,
  currentPayment,
  tool,
  onToolChange,
  delta,
  onDeltaChange,
  overpayOrSave,
  today,
  testID = "mortgage-what-if",
}: MortgageWhatIfProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <OptionList
        label={ZONE.tools}
        options={TOOLS}
        value={tool}
        onChange={onToolChange}
        testID={`${testID}-tool`}
      />
      <Button
        label={overpayOrSave.label}
        accessibilityLabel={overpayOrSave.accessibilityLabel}
        variant="link"
        size="sm"
        accessibilityRole="link"
        testID={`${testID}-overpay-or-save`}
        onPress={overpayOrSave.onPress}
      />
      {tool === "overpayment" ? (
        <Overpay
          values={values}
          onChange={onChange}
          mortgageType={mortgageType}
          today={today}
          testID={`${testID}-overpay`}
        />
      ) : (
        <RateChange
          values={values}
          mortgageType={mortgageType}
          fixEnd={fixEnd}
          currentPayment={currentPayment}
          delta={delta}
          onDeltaChange={onDeltaChange}
          testID={`${testID}-rate`}
        />
      )}
      <CollapsibleDrawer
        label={ZONE.startingFigures}
        openLabel={ZONE.startingFigures}
        testID={`${testID}-starting`}
      >
        <StartingFigures values={values} saved={saved} onChange={onChange} testID={testID} />
      </CollapsibleDrawer>
    </View>
  );
}

function Overpay({
  values,
  onChange,
  mortgageType,
  today,
  testID,
}: Pick<MortgageWhatIfProps, "values" | "onChange" | "mortgageType" | "today"> & {
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const interestOnly = mortgageType === "interest-only";
  const selected = useMemo(
    () => selectOverpayment(values, mortgageType, today),
    [values, mortgageType, today],
  );
  const field = (
    <FormField label={OVERPAY.extra}>
      <InfoTip
        term={OVERPAY.limitsTerm}
        label={OVERPAY.limitsLabel}
        body={OVERPAY.ercNote}
        testID={`${testID}-limits`}
      />
      <CurrencyInput
        value={shown(values.overpayment)}
        onValueChange={(value) => onChange("overpayment", value ?? 0)}
        accessibilityLabel={OVERPAY.extra}
        accessibilityHint={OVERPAY.ercNote}
        testID={`${testID}-extra`}
      />
    </FormField>
  );
  if (!selected) {
    return (
      <View style={styles.panel} testID={testID}>
        {field}
        <Text color="secondary" testID={`${testID}-empty`}>
          {overpayEmptyPrompt(values.loanAmount, values.interestRate, values.remainingTerm)}
        </Text>
      </View>
    );
  }
  const { result } = selected;
  const hasOverpayment = values.overpayment > 0;
  const reduced = interestOnly && result.monthsSaved === 0;
  const label = reduced ? OVERPAY.lessAtEnd : OVERPAY.soonerBy;
  const figure = hasOverpayment
    ? overpayOutcome(reduced, result.principalReduced, result.monthsSaved)
    : OVERPAY.emptyPrompt;
  const note = hasOverpayment
    ? overpayNote(selected.interestSavedEstimate, values.interestRate)
    : rateAssumption(values.interestRate);
  const row = hasOverpayment
    ? `${interestOnly ? OVERPAY.interestPaymentWithExtra : OVERPAY.paymentWithExtra}: ${formatWholePounds(selected.paymentWithExtra)}`
    : null;
  return (
    <View style={styles.panel} testID={testID}>
      {field}
      <View
        accessible
        accessibilityLabel={[hasOverpayment ? label : null, figure, note, row]
          .filter(Boolean)
          .join(", ")}
        style={styles.result}
        testID={`${testID}-result`}
      >
        {hasOverpayment ? (
          <Text textStyle="label.md" color="secondary">
            {label}
          </Text>
        ) : null}
        <Text
          textStyle={hasOverpayment ? "heading.md" : "body.md"}
          color={hasOverpayment ? "primary" : "secondary"}
          tabular
          testID={`${testID}-outcome`}
        >
          {figure}
        </Text>
        <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-note`}>
          {note}
        </Text>
        {row ? (
          <Text textStyle="body.sm" tabular testID={`${testID}-row`}>
            {row}
          </Text>
        ) : null}
      </View>
      <Text textStyle="label.md">{OVERPAY.chartTitle}</Text>
      <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-summary`}>
        {overpaySummary({
          overpayment: values.overpayment,
          savedEstimate: selected.interestSavedEstimate,
          interestSaved: result.interestSaved,
          monthsSaved: result.monthsSaved,
          interestOnly,
          loanAmount: values.loanAmount,
          totalMonths: result.totalMonths,
        })}
      </Text>
      <CollapsibleDrawer
        label={SHOW_DATA.show}
        openLabel={SHOW_DATA.hide}
        testID={`${testID}-data`}
      >
        <DataList
          caption={overpayTableCaption(hasOverpayment)}
          rows={selected.rows.map((r) => ({
            id: String(r.monthIndex),
            label: String(r.year),
            figure: formatWholePounds(r.standard),
            spoken: `${hasOverpayment ? OVERPAY.noOverpayment : OVERPAY.balanceOwed} ${formatWholePounds(r.standard)}`,
            detail: hasOverpayment
              ? { label: OVERPAY.withOverpayment, figure: formatWholePounds(r.overpay) }
              : undefined,
          }))}
          testID={`${testID}-table`}
        />
      </CollapsibleDrawer>
    </View>
  );
}

function RateChange({
  values,
  mortgageType,
  fixEnd,
  currentPayment,
  delta,
  onDeltaChange,
  testID,
}: Pick<
  MortgageWhatIfProps,
  "values" | "mortgageType" | "fixEnd" | "currentPayment" | "delta" | "onDeltaChange"
> & { testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const loan = values.loanAmount > 0 ? values.loanAmount : null;
  const rate = values.interestRate > 0 ? values.interestRate : null;
  const term = values.remainingTerm > 0 ? values.remainingTerm : null;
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
  return (
    <View style={styles.panel} testID={testID}>
      {change && loan !== null && rate !== null ? (
        <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-basis`}>
          {rateChangeBasis(loan, rate, fixEnd)}
        </Text>
      ) : null}
      <FormField label={RATE_CHANGE.delta} hint={RATE_CHANGE.deltaHint}>
        <PercentInput
          value={delta}
          onValueChange={(value) => onDeltaChange(value)}
          accessibilityLabel={RATE_CHANGE.delta}
          accessibilityHint={RATE_CHANGE.deltaHint}
          testID={`${testID}-delta`}
        />
      </FormField>
      {change && shownFigures ? (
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
      )}
    </View>
  );
}

function StartingFigures({
  values,
  saved,
  onChange,
  testID,
}: Pick<MortgageWhatIfProps, "values" | "saved" | "onChange"> & { testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  // The term is held in years (a stored term in months reads as 18.1666...), so it is shown and
  // typed as whole years and months, as web's: "18 years 2 months", never a decimal.
  const totalMonths = Math.max(1, Math.round(values.remainingTerm * 12));
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const setTerm = (nextYears: number, nextMonths: number) =>
    onChange("remainingTerm", Math.max(1, nextYears * 12 + nextMonths) / 12);
  const edited = (key: keyof typeof values) =>
    values[key] !== saved[key] ? (
      <Text textStyle="body.sm" color="secondary" testID={`${testID}-edited-${key}`}>
        {STARTING.edited}
      </Text>
    ) : null;
  return (
    <View style={styles.panel}>
      <InfoTip term={STARTING.hint} body={STARTING.info} testID={`${testID}-starting-info`}>
        <Text textStyle="body.sm" color="secondary">
          {STARTING.hint}
        </Text>
      </InfoTip>
      <FormField label={STARTING.balance}>
        <CurrencyInput
          value={shown(values.loanAmount)}
          onValueChange={(value) => onChange("loanAmount", value ?? 0)}
          accessibilityLabel={STARTING.balance}
          testID={`${testID}-balance`}
        />
      </FormField>
      {edited("loanAmount")}
      <FormField label={STARTING.rate}>
        <PercentInput
          value={shown(values.interestRate)}
          onValueChange={(value) => onChange("interestRate", value ?? 0)}
          accessibilityLabel={STARTING.rate}
          testID={`${testID}-rate-to-try`}
        />
      </FormField>
      {edited("interestRate")}
      <View style={styles.term}>
        <View style={styles.termField}>
          <FormField label={STARTING.years}>
            <WholeNumberInput
              value={years}
              onValueChange={(value) => setTerm(value ?? 0, months)}
              accessibilityLabel={STARTING.years}
              testID={`${testID}-years`}
            />
          </FormField>
        </View>
        <View style={styles.termField}>
          <FormField label={STARTING.months}>
            <WholeNumberInput
              value={months}
              onValueChange={(value) => setTerm(years, Math.min(11, value ?? 0))}
              accessibilityLabel={STARTING.months}
              testID={`${testID}-months`}
            />
          </FormField>
        </View>
      </View>
      {edited("remainingTerm")}
    </View>
  );
}
