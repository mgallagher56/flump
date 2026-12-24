import { SHOW_DATA } from "@flump/copy/accounts";
import {
  DEPOSIT,
  depositOutcomeText,
  depositRateNote,
  estimatedBalanceIn,
  FORECAST,
  forecastChartSummary,
  formatEstimate,
  goalSentence,
  inYears,
  reachedByLabel,
  stillToSave,
  ZONE,
} from "@flump/copy/savings";
import { selectChartScale } from "@flump/finance-engine/accounts";
import { formatSavingsDuration } from "@flump/finance-engine/savings";
import type {
  CalendarMonth,
  DepositOutcome,
  DepositTimelineValues,
  SavingsForecast,
  SavingsForecastValues,
} from "@flump/finance-engine/savings";
import { useMemo } from "react";
import type { ReactNode } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { ChartFigure } from "../ChartFigure/ChartFigure";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { InfoTip, useInfoTip } from "../InfoTip/InfoTip";
import { formatWholePounds } from "../Money/Money";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { unreadableError, useUnreadable } from "../ToolInputs/ToolInputs";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles, MAX_YEARS, MIN_YEARS } from "./SavingsWhatIf.styles";

export type SavingsTool = "forecast" | "deposit";

const TOOLS = [
  { value: "forecast", label: ZONE.forecast },
  { value: "deposit", label: ZONE.deposit },
] as const;

export interface SavingsWhatIfProps {
  tool: SavingsTool;
  onToolChange: (tool: SavingsTool) => void;
  /** "Balance over time"'s inputs: the saved ones until the person types. */
  forecastValues: SavingsForecastValues;
  onForecastChange: <K extends keyof SavingsForecastValues>(
    key: K,
    value: SavingsForecastValues[K],
  ) => void;
  /** The engine's `selectSavingsForecast` for those inputs. */
  forecast: SavingsForecast;
  /** Whether the opening rate is the average of the accounts' saved rates, so the field says so. */
  hasSavedRate?: boolean;
  /** The calendar year of "today", for the yearly table's labels. */
  startYear: number;
  /** "Time to a target"'s inputs. */
  depositValues: DepositTimelineValues;
  onDepositChange: <K extends keyof DepositTimelineValues>(
    key: K,
    value: DepositTimelineValues[K],
  ) => void;
  /** The engine's `depositOutcome` for those inputs. */
  deposit: DepositOutcome;
  /** The accounts' average rate that outcome counts (the engine's `seedRate`); null for none. */
  depositRate: number | null;
  /** The engine's `depositReachedBy` month, while the outcome is a number of months. */
  reachedBy: CalendarMonth | null;
  /** Defaults to "savings-what-if". */
  testID?: string;
}

/**
 * The Savings what-if (E12 S12), web's two tools with typed amounts in place of sliders (ruling 5):
 * "Balance over time" (monthly amount, rate and years, with today's money and a goal one step
 * away; the result, a one-series chart and web's outcome sentences, the goal as a sentence only,
 * ruling 4) and "Time to a target". Every figure is the engine's, passed in; it reads and writes
 * scenario state only, never saved data. On a wide page each tool's fields sit in 4 twelfths beside
 * its outcome in 8, as web's `SavingsForecast` and `DepositTimeline` (`controlsSpan={4}`).
 */
export function SavingsWhatIf({
  tool,
  onToolChange,
  testID = "savings-what-if",
  ...props
}: SavingsWhatIfProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <OptionList
        label={ZONE.tools}
        labelHidden
        variant="segmented"
        options={TOOLS}
        value={tool}
        onChange={onToolChange}
        testID={`${testID}-tool`}
      />
      {tool === "forecast" ? (
        <Grow {...props} testID={`${testID}-grow`} />
      ) : (
        <Target {...props} testID={`${testID}-target`} />
      )}
    </View>
  );
}

/** The Grow panel's typed fields. */
type GrowField = "monthly" | "rate" | "years" | "goal";
/** The Target panel's typed fields. */
type TargetField = "targetDeposit" | "monthlySaving";

type PanelProps = Omit<SavingsWhatIfProps, "tool" | "onToolChange" | "testID"> & {
  testID: string;
};

function Grow({
  forecastValues: values,
  onForecastChange,
  forecast,
  hasSavedRate = false,
  startYear,
  testID,
}: PanelProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const unreadable = useUnreadable<GrowField>({
    monthly: values.monthly,
    rate: values.rate,
    years: values.years,
    goal: values.goal,
  });
  const result = forecast.projection;
  const { fractions, ticks } = useMemo(
    () => selectChartScale(result.points.map((p) => p.balance)),
    [result.points],
  );
  const goal = goalSentence(forecast.goal, forecast.goalSearchYears);
  // Web's `SavingsForecast` split: the fields and options on the left, the outcome, chart and data
  // on the right on a wide page; stacked 12 apart, as before, anywhere else. One tree throughout.
  const controls = (
    <>
      <FormField
        label={FORECAST.monthly}
        hint={FORECAST.monthlyHint}
        error={unreadable.has("monthly") ? unreadableError("money") : null}
      >
        <CurrencyInput
          value={values.monthly}
          onValueChange={unreadable.read("monthly", (value) => onForecastChange("monthly", value))}
          accessibilityLabel={FORECAST.monthly}
          accessibilityHint={FORECAST.monthlyHint}
          testID={`${testID}-monthly`}
        />
      </FormField>
      <FormField
        label={FORECAST.rate}
        hint={hasSavedRate ? FORECAST.rateHint : undefined}
        error={unreadable.has("rate") ? unreadableError("percent", 1) : null}
      >
        <PercentInput
          value={values.rate}
          decimals={1}
          onValueChange={unreadable.read("rate", (value) => onForecastChange("rate", value))}
          accessibilityLabel={FORECAST.rate}
          accessibilityHint={hasSavedRate ? FORECAST.rateHint : undefined}
          testID={`${testID}-rate`}
        />
      </FormField>
      <FormField
        label={FORECAST.years}
        error={unreadable.has("years") ? unreadableError("whole") : null}
      >
        <WholeNumberInput
          value={values.years}
          suffix={FORECAST.yearsSuffix}
          // A blank field keeps the last years until a number is typed, as web's slider never
          // empties; the range is web's, 1 to 40.
          onValueChange={unreadable.read("years", (value) => {
            if (value !== null) {
              onForecastChange("years", Math.min(MAX_YEARS, Math.max(MIN_YEARS, value)));
            }
          })}
          accessibilityLabel={FORECAST.years}
          testID={`${testID}-years`}
        />
      </FormField>
      <CollapsibleDrawer
        label={FORECAST.options}
        openLabel={FORECAST.options}
        testID={`${testID}-options`}
      >
        <View style={styles.panel}>
          <InfoTip
            term={FORECAST.todaysMoneyTerm}
            body={FORECAST.todaysMoneyInfo}
            testID={`${testID}-todays-money-info`}
            fill
          >
            <Switch
              label={FORECAST.todaysMoney}
              value={values.todaysMoney}
              onValueChange={(next) => onForecastChange("todaysMoney", next)}
              testID={`${testID}-todays-money`}
            />
          </InfoTip>
          <FormField
            label={FORECAST.goal}
            error={unreadable.has("goal") ? unreadableError("money") : null}
          >
            <InfoTip term={FORECAST.goal} body={FORECAST.goalInfo} testID={`${testID}-goal-info`} />
            <CurrencyInput
              value={values.goal}
              onValueChange={unreadable.read("goal", (value) => onForecastChange("goal", value))}
              accessibilityLabel={FORECAST.goal}
              accessibilityHint={FORECAST.goalInfo}
              testID={`${testID}-goal`}
            />
          </FormField>
        </View>
      </CollapsibleDrawer>
    </>
  );
  const results = result.flat ? (
    <Text color="secondary" testID={`${testID}-prompt`}>
      {FORECAST.prompt}
    </Text>
  ) : (
    <>
      <Outcome
        label={estimatedBalanceIn(values.years)}
        spoken={[formatEstimate(result.final), goal]}
        explain={FORECAST.explain}
        testID={`${testID}-result`}
      >
        <Text textStyle="heading.md" tabular testID={`${testID}-outcome`}>
          {formatEstimate(result.final)}
        </Text>
        {goal ? (
          <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-goal-line`}>
            {goal}
          </Text>
        ) : null}
      </Outcome>
      <ChartFigure
        points={fractions.map((fraction) => ({ fraction, carried: false }))}
        ticks={ticks}
        forecast
        title={FORECAST.chartTitle}
        summary={forecastChartSummary(values.todaysMoney)}
        endLabel={inYears(values.years)}
        testID={`${testID}-chart`}
      />
      <CollapsibleDrawer
        label={SHOW_DATA.show}
        openLabel={SHOW_DATA.hide}
        testID={`${testID}-data`}
      >
        <View style={styles.panel}>
          <DataList
            rows={[
              {
                id: "paid-in",
                label: FORECAST.paidIn,
                figure: formatWholePounds(result.paidIn),
              },
              {
                id: "interest",
                label: FORECAST.interest,
                figure: formatEstimate(result.interest),
              },
            ]}
            testID={`${testID}-split`}
          />
          <DataList
            caption={FORECAST.tableCaption}
            rows={result.points.map((p) => ({
              id: String(p.year),
              label: String(startYear + p.year),
              // The first row is what is saved now, so it is not an estimate.
              figure: p.year === 0 ? formatWholePounds(p.balance) : formatEstimate(p.balance),
            }))}
            testID={`${testID}-table`}
          />
        </View>
      </CollapsibleDrawer>
    </>
  );
  return (
    <SimulatorSplitLayout
      controls={controls}
      results={results}
      controlsSpan={4}
      gap="3"
      testID={testID}
    />
  );
}

/**
 * One tool's outcome, read as one item, with web's info button beside its label. The explanation
 * opens under the figure, so opening it never moves the figure being read.
 */
function Outcome({
  label,
  spoken,
  explain,
  children,
  testID,
}: {
  label: string;
  /** What is read after the label. */
  spoken: ReadonlyArray<string | null>;
  explain: string;
  children: ReactNode;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { row, panel } = useInfoTip({
    term: label,
    body: explain,
    // The label is read with the figure below.
    children: (
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        <Text textStyle="label.md" color="secondary">
          {label}
        </Text>
      </View>
    ),
    testID: `${testID}-info`,
  });
  return (
    <View style={styles.result}>
      {row}
      <View
        accessible
        accessibilityLabel={[label, ...spoken].filter(Boolean).join(", ")}
        style={styles.result}
        testID={testID}
      >
        {children}
      </View>
      {panel}
    </View>
  );
}

function Target({
  depositValues: values,
  onDepositChange,
  deposit,
  depositRate,
  reachedBy,
  testID,
}: PanelProps) {
  const unreadable = useUnreadable<TargetField>({
    targetDeposit: values.targetDeposit,
    monthlySaving: values.monthlySaving,
  });
  const handleTarget = (field: TargetField) =>
    unreadable.read(field, (value) => onDepositChange(field, value));
  // Web's `DepositTimeline` split: the two fields on the left, the outcome on the right on a wide
  // page; stacked 12 apart, as before, anywhere else.
  const controls = (
    <>
      <FormField
        label={DEPOSIT.target}
        error={unreadable.has("targetDeposit") ? unreadableError("money") : null}
      >
        <CurrencyInput
          value={values.targetDeposit}
          onValueChange={handleTarget("targetDeposit")}
          accessibilityLabel={DEPOSIT.target}
          testID={`${testID}-amount`}
        />
      </FormField>
      <FormField
        label={DEPOSIT.monthly}
        error={unreadable.has("monthlySaving") ? unreadableError("money") : null}
      >
        <CurrencyInput
          value={values.monthlySaving}
          onValueChange={handleTarget("monthlySaving")}
          accessibilityLabel={DEPOSIT.monthly}
          testID={`${testID}-monthly`}
        />
      </FormField>
    </>
  );
  const note =
    deposit.kind === "months"
      ? `${stillToSave(deposit.stillToSave)} ${depositRateNote(depositRate)}`
      : null;
  const results =
    deposit.kind === "months" ? (
      <Outcome
        label={DEPOSIT.outcomeLabel}
        spoken={[
          formatSavingsDuration(deposit.months),
          reachedBy ? `${DEPOSIT.reachedBy} ${reachedByLabel(reachedBy)}` : null,
          note,
        ]}
        explain={DEPOSIT.explain}
        testID={`${testID}-result`}
      >
        <Text textStyle="heading.md" tabular testID={`${testID}-outcome`}>
          {formatSavingsDuration(deposit.months)}
        </Text>
        {reachedBy ? (
          <Text tabular testID={`${testID}-reached-by`}>
            {`${DEPOSIT.reachedBy}: ${reachedByLabel(reachedBy)}`}
          </Text>
        ) : null}
        <Text textStyle="body.sm" color="secondary" tabular>
          {note}
        </Text>
      </Outcome>
    ) : (
      <Text color="secondary" testID={`${testID}-outcome`}>
        {depositOutcomeText(deposit)}
      </Text>
    );
  return (
    <SimulatorSplitLayout
      controls={controls}
      results={results}
      controlsSpan={4}
      gap="3"
      testID={testID}
    />
  );
}
