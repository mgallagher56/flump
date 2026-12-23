import { SHOW_DATA } from "@flump/copy/accounts";
import {
  OVERPAY,
  overpayEmptyPrompt,
  overpayNote,
  overpayOutcome,
  overpaySummary,
  overpayTableCaption,
  rateAssumption,
  STARTING,
  ZONE,
} from "@flump/copy/mortgage";
import { selectOverpayment } from "@flump/finance-engine/mortgage";
import type {
  FixedRateEndFact,
  MortgageScenarioValues,
  RepaymentType,
} from "@flump/finance-engine/mortgage";
import type { MortgageBesidePensionSaved } from "@flump/finance-engine/mortgage-beside-pension";
import { useContext, useMemo, useState } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DataList } from "../DataList/DataList";
import { FieldResets, FormField } from "../FormField/FormField";
import { InfoTip } from "../InfoTip/InfoTip";
import { formatWholePounds } from "../Money/Money";
import { MortgageBesidePension } from "../MortgageBesidePension/MortgageBesidePension";
import type { BesidePensionInputs } from "../MortgageBesidePension/MortgageBesidePension";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { RateChangeTool } from "../RateChangeTool/RateChangeTool";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { Text } from "../Text/Text";
import { unreadableError, useUnreadable, withKey } from "../ToolInputs/ToolInputs";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./MortgageWhatIf.styles";

export type MortgageTool = "overpayment" | "rate-change" | "beside-pension";

const TOOLS = [
  { value: "overpayment", label: ZONE.overpay },
  { value: "rate-change", label: ZONE.rateChange },
] as const;
const TOOLS_WITH_PENSION = [
  ...TOOLS,
  { value: "beside-pension", label: ZONE.besidePension },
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
  /** Web's third tool, "Overpay or save": the app's own calculator since S14. Left out outside the UK. */
  overpayOrSave?: { label: string; accessibilityLabel?: string; onPress: () => void };
  /** What "Overpay beside a pension" reads. Left out while its area is off, outside the UK, and for buy to let. */
  besidePension?: {
    saved: MortgageBesidePensionSaved;
    inputs: BesidePensionInputs;
    onInputsChange: (change: Partial<BesidePensionInputs>) => void;
  } | null;
  /** The month the yearly table counts from. */
  today: Date;
  /** Defaults to "mortgage-what-if". */
  testID?: string;
}

/** The Starting figures' typed fields: years and months both write the term. */
type StartingField = "loanAmount" | "interestRate" | "years" | "months";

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
  besidePension = null,
  today,
  testID = "mortgage-what-if",
}: MortgageWhatIfProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <OptionList
        label={ZONE.tools}
        options={besidePension ? TOOLS_WITH_PENSION : TOOLS}
        value={tool}
        onChange={onToolChange}
        testID={`${testID}-tool`}
      />
      {overpayOrSave ? (
        <Button
          label={overpayOrSave.label}
          accessibilityLabel={overpayOrSave.accessibilityLabel}
          variant="link"
          size="sm"
          accessibilityRole="link"
          testID={`${testID}-overpay-or-save`}
          onPress={overpayOrSave.onPress}
        />
      ) : null}
      {tool === "beside-pension" && besidePension ? (
        <MortgageBesidePension
          values={values}
          mortgageType={mortgageType}
          onOverpaymentChange={(value) => onChange("overpayment", value)}
          {...besidePension}
          today={today}
          testID={`${testID}-beside-pension`}
        />
      ) : tool === "overpayment" ? (
        <Overpay
          values={values}
          onChange={onChange}
          mortgageType={mortgageType}
          today={today}
          testID={`${testID}-overpay`}
        />
      ) : (
        <RateChangeTool
          mode="saved-mortgage"
          loanGbp={shown(values.loanAmount)}
          annualRatePct={shown(values.interestRate)}
          termYears={shown(values.remainingTerm)}
          deltaPct={delta}
          onDeltaChange={onDeltaChange}
          mortgageType={mortgageType}
          fixEnd={fixEnd}
          currentMonthlyPaymentGbp={currentPayment}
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
  const unreadable = useUnreadable({ overpayment: values.overpayment });
  const interestOnly = mortgageType === "interest-only";
  const selected = useMemo(
    () => selectOverpayment(values, mortgageType, today),
    [values, mortgageType, today],
  );
  const field = (
    <FormField
      label={OVERPAY.extra}
      error={unreadable.has("overpayment") ? unreadableError("money") : null}
    >
      <InfoTip
        term={OVERPAY.limitsTerm}
        label={OVERPAY.limitsLabel}
        body={OVERPAY.ercNote}
        testID={`${testID}-limits`}
      />
      <CurrencyInput
        value={shown(values.overpayment)}
        // A blank extra is no overpayment: the field shows blank and the tool reads £0 extra.
        onValueChange={unreadable.read("overpayment", (value) =>
          onChange("overpayment", value ?? 0),
        )}
        accessibilityLabel={OVERPAY.extra}
        accessibilityHint={OVERPAY.ercNote}
        testID={`${testID}-extra`}
      />
    </FormField>
  );
  // Web's `OverpaymentSimulator` split: the extra in 4 twelfths beside the outcome, summary and
  // table in 8 on a wide page; stacked 12 apart, as before, anywhere else. One tree throughout.
  const split = (results: ReactNode) => (
    <SimulatorSplitLayout
      controls={field}
      results={results}
      controlsSpan={4}
      gap="3"
      testID={testID}
    />
  );
  if (!selected) {
    return split(
      <Text color="secondary" testID={`${testID}-empty`}>
        {overpayEmptyPrompt(values.loanAmount, values.interestRate, values.remainingTerm)}
      </Text>,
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
  return split(
    <>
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
    </>,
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
  // A blank years or months box shows blank and counts as 0 of its unit, as a person reads an
  // empty box; with both blank the last readable term stands (S18 ruling 7, blank stays blank).
  const [blank, setBlank] = useState<ReadonlySet<"years" | "months">>(() => new Set());
  // A reset of the what-if draws the boxes afresh with the saved term, so no box is blank after it.
  const resets = useContext(FieldResets);
  const [seenResets, setSeenResets] = useState(resets);
  if (resets !== seenResets) {
    setSeenResets(resets);
    setBlank(new Set());
  }
  // The term is held in years (a stored term in months reads as 18.1666...), so it is shown and
  // typed as whole years and months, as web's: "18 years 2 months", never a decimal.
  const totalMonths = Math.max(1, Math.round(values.remainingTerm * 12));
  const years = Math.floor(totalMonths / 12);
  const months = totalMonths % 12;
  const unreadable = useUnreadable<StartingField>({
    loanAmount: values.loanAmount,
    interestRate: values.interestRate,
    years,
    months,
  });
  const setTerm = (nextYears: number, nextMonths: number) =>
    onChange("remainingTerm", Math.max(1, nextYears * 12 + nextMonths) / 12);
  const typeTerm = (field: "years" | "months", value: number | null) => {
    const other = field === "years" ? "months" : "years";
    setBlank((was) => withKey(was, field, value === null));
    if (value === null && blank.has(other)) {
      return;
    }
    const nextYears = field === "years" ? (value ?? 0) : blank.has("years") ? 0 : years;
    const nextMonths =
      field === "months" ? Math.min(11, value ?? 0) : blank.has("months") ? 0 : months;
    setTerm(nextYears, nextMonths);
  };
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
      <FormField
        label={STARTING.balance}
        error={unreadable.has("loanAmount") ? unreadableError("money") : null}
      >
        <CurrencyInput
          value={shown(values.loanAmount)}
          // Blank shows blank and the outcome keeps the last balance it could read.
          onValueChange={unreadable.read("loanAmount", (value) => {
            if (value !== null) {
              onChange("loanAmount", value);
            }
          })}
          accessibilityLabel={STARTING.balance}
          testID={`${testID}-balance`}
        />
      </FormField>
      {edited("loanAmount")}
      <FormField
        label={STARTING.rate}
        error={unreadable.has("interestRate") ? unreadableError("percent") : null}
      >
        <PercentInput
          value={shown(values.interestRate)}
          // Blank shows blank and the outcome keeps the last rate it could read.
          onValueChange={unreadable.read("interestRate", (value) => {
            if (value !== null) {
              onChange("interestRate", value);
            }
          })}
          accessibilityLabel={STARTING.rate}
          testID={`${testID}-rate-to-try`}
        />
      </FormField>
      {edited("interestRate")}
      <View style={styles.term}>
        <View style={styles.termField}>
          <FormField
            label={STARTING.years}
            error={unreadable.has("years") ? unreadableError("whole") : null}
          >
            <WholeNumberInput
              value={blank.has("years") ? null : years}
              onValueChange={unreadable.read("years", (value) => typeTerm("years", value))}
              accessibilityLabel={STARTING.years}
              testID={`${testID}-years`}
            />
          </FormField>
        </View>
        <View style={styles.termField}>
          <FormField
            label={STARTING.months}
            error={unreadable.has("months") ? unreadableError("whole") : null}
          >
            <WholeNumberInput
              value={blank.has("months") ? null : months}
              onValueChange={unreadable.read("months", (value) => typeTerm("months", value))}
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
