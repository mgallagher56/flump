import { ASSUMPTIONS, COUNTED, ZONE } from "@flump/copy/retirement";
import {
  RETIREMENT_GROWTH_CASES,
  WORKPLACE_SALARY_NOT_SET_TEXT,
} from "@flump/finance-engine/retirement";
import type {
  RetirementGrowthCase,
  RetirementScenario,
  RetirementScenarioValues,
  RetirementWithdrawalMethod,
} from "@flump/finance-engine/retirement";
import { useMemo } from "react";
import type { ReactElement } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { useLargeText } from "../../theme/useTextScale";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InfoTip } from "../InfoTip/InfoTip";
import { OptionList } from "../OptionList/OptionList";
import { PercentInput } from "../PercentInput/PercentInput";
import { RetirementPotChart } from "../RetirementPotChart/RetirementPotChart";
import { RetirementYearList } from "../RetirementYearList/RetirementYearList";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { unreadableError, useUnreadable } from "../ToolInputs/ToolInputs";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./RetirementWhatIf.styles";

/** The what-if's typed inputs (ruling 2: typed in place of web's sliders). */
export type RetirementInputKey =
  | "retirementAge"
  | "planToAge"
  | "employeePercent"
  | "extraMonthly"
  | "lowerPayFromAge"
  | "lowerPayYearly";

/** The what-if's choices: a switch and two option lists. */
type RetirementChoiceKey = "useQualifyingEarnings" | "growthCase" | "withdrawalMethod";

const WITHDRAWAL_OPTIONS: ReadonlyArray<{ value: RetirementWithdrawalMethod; label: string }> = [
  { value: "ufpls", label: ZONE.ufpls },
  { value: "lumpSum", label: ZONE.lumpSum },
];

export interface RetirementWhatIfProps {
  /** The engine's `selectRetirementScenario` for these values. */
  scenario: RetirementScenario;
  /** The values the scenario is worked out from: the saved plan's until the person types. */
  values: RetirementScenarioValues;
  /** "Middle case (4%)": each growth case with its rate (`RetirementPage.caseLabels`). */
  caseLabels: Record<RetirementGrowthCase, string>;
  /** A saved salary: the contribution is a percentage of pay; without one, extra pounds a month. */
  hasWorkplace: boolean;
  /** What each typed input holds: null while blank or unreadable. */
  typed: Record<RetirementInputKey, number | null>;
  /** A typed figure the input cannot take, said under it. While any shows, no result shows. */
  errors: Partial<Record<RetirementInputKey, string>>;
  /** Null for an empty input; NaN for lower pay words that cannot be read. */
  onType: (key: RetirementInputKey, value: number | null) => void;
  onChange: <K extends RetirementChoiceKey>(key: K, value: RetirementScenarioValues[K]) => void;
  /** "October 2026: £149,000", from saved check-ins; null hides the section. */
  countedLine: string | null;
  /** A workplace rate saved without a salary: the drawer says the contribution is left out. */
  workplaceSalaryNotSet: boolean;
  /** Opens the app's Pension page (ruling 8). */
  onOpenPension: () => void;
  /** Defaults to "retirement-what-if". */
  testID?: string;
}

/** An optional figure as typed: null while empty, NaN for words the input cannot read. */
const typedFigure = (value: number | null, text: string) =>
  value === null && text.trim() !== "" ? Number.NaN : value;

/** What the inputs alone take. */
type InputsProps = Pick<
  RetirementWhatIfProps,
  | "scenario"
  | "values"
  | "caseLabels"
  | "hasWorkplace"
  | "typed"
  | "errors"
  | "onType"
  | "onChange"
  | "testID"
>;

/** What the outcome alone takes. */
type OutcomeProps = Pick<
  RetirementWhatIfProps,
  | "scenario"
  | "values"
  | "errors"
  | "countedLine"
  | "hasWorkplace"
  | "workplaceSalaryNotSet"
  | "onOpenPension"
> & { wide: boolean; testID: string };

/** The what-if's two parts, as a `ScenarioZone` holds them. */
export interface RetirementWhatIfParts {
  /** The zone's children: every field and choice, 16 apart. */
  readonly inputs: ReactElement;
  /** The zone's `result`, or null while there is nothing to show (a phone only). */
  readonly outcome: ReactElement | null;
}

/**
 * The Retirement what-if (E12 S21), web's inputs as typed figures (ruling 2) over the saved plan:
 * retirement age, plan to age, the contribution (a percentage in half steps with the pay that
 * counts switch, or extra pounds a month), the growth case and how tax-free cash is taken. Then the
 * outcome: the result with its note and the State Pension age row, "Pot each year", "Counted
 * towards retirement" and the drawer "Assumptions, pots and year by year". Every figure and
 * sentence is the engine's, passed in. It holds scenario state only: nothing here saves or sends
 * anything, and no hero or strip figure reads it.
 *
 * The two parts go in the Retirement screen's `ScenarioZone`, the inputs as its children and the
 * outcome as its `result`, so on a wide page they sit side by side as web's `SimulatorSplitLayout`
 * and on a phone the outcome sits 16 under the inputs. This is the one place that decides whether
 * the outcome shows. On a phone: the result unless an input is out of bounds, and "Counted towards
 * retirement" whenever there is a saved line; with neither, no outcome at all, as before. On a wide
 * page always, so its column stays beside the inputs: while an input is out of bounds the result's
 * place holds web's empty prompt (`ResultBlock`'s `emptyPrompt`), never an empty column.
 */
export function retirementWhatIfParts({
  wide,
  testID = "retirement-what-if",
  ...props
}: RetirementWhatIfProps & {
  /** The page is wide (`usePageLayout().wide`). */
  wide: boolean;
}): RetirementWhatIfParts {
  const hasError = Object.values(props.errors).some(Boolean);
  const shows = wide || !hasError || props.countedLine !== null;
  return {
    inputs: <Inputs {...props} testID={testID} />,
    outcome: shows ? <Outcome {...props} wide={wide} testID={testID} /> : null,
  };
}

/** The what-if's inputs alone, 16 apart. */
function Inputs({ testID = "retirement-what-if", ...props }: InputsProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <View style={styles.base} testID={testID}>
      <InputFields {...props} testID={testID} />
    </View>
  );
}

function InputFields({
  scenario,
  values,
  caseLabels,
  hasWorkplace,
  typed,
  errors,
  onType,
  onChange,
  testID,
}: InputsProps & { testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const unreadable = useUnreadable<RetirementInputKey>(typed);
  const handleType = (key: RetirementInputKey) =>
    unreadable.read(key, (value) => onType(key, value));
  const errorFor = (key: RetirementInputKey) =>
    unreadable.has(key)
      ? unreadableError(
          key === "employeePercent" ? "percent" : key === "extraMonthly" ? "money" : "whole",
          1,
        )
      : errors[key];
  const { lowerPay } = scenario;
  const growthOptions = RETIREMENT_GROWTH_CASES.map((c) => ({ value: c, label: caseLabels[c] }));
  return (
    <>
      <FormField label={ZONE.retirementAge} error={errorFor("retirementAge")}>
        <WholeNumberInput
          value={typed.retirementAge}
          onValueChange={handleType("retirementAge")}
          accessibilityLabel={ZONE.retirementAge}
          testID={`${testID}-retirement-age`}
        />
      </FormField>
      <FormField label={ZONE.planToAge} error={errorFor("planToAge")}>
        <WholeNumberInput
          value={typed.planToAge}
          onValueChange={handleType("planToAge")}
          prefix={ZONE.planToAgePrefix}
          accessibilityLabel={`${ZONE.planToAge} ${ZONE.planToAgePrefix}`}
          testID={`${testID}-plan-to-age`}
        />
      </FormField>
      {hasWorkplace ? (
        <>
          <FormField
            label={ZONE.contribution}
            hint={scenario.contributionHelper}
            error={errorFor("employeePercent")}
          >
            <PercentInput
              value={typed.employeePercent}
              decimals={1}
              onValueChange={handleType("employeePercent")}
              accessibilityLabel={ZONE.contribution}
              accessibilityHint={scenario.contributionHelper}
              testID={`${testID}-contribution`}
            />
          </FormField>
          <InfoTip
            term={ZONE.qualifyingEarningsTerm}
            body={scenario.qualifyingEarningsTip}
            testID={`${testID}-qualifying-info`}
            fill
          >
            <View style={styles.fill}>
              <Switch
                label={ZONE.qualifyingEarnings}
                value={values.useQualifyingEarnings}
                onValueChange={(next) => onChange("useQualifyingEarnings", next)}
                testID={`${testID}-qualifying`}
              />
            </View>
          </InfoTip>
        </>
      ) : (
        <FormField
          label={ZONE.extraMonthly}
          hint={ZONE.extraMonthlyHelper}
          error={errorFor("extraMonthly")}
        >
          <CurrencyInput
            value={typed.extraMonthly}
            onValueChange={handleType("extraMonthly")}
            accessibilityLabel={ZONE.extraMonthly}
            accessibilityHint={ZONE.extraMonthlyHelper}
            testID={`${testID}-extra-monthly`}
          />
        </FormField>
      )}
      {lowerPay.offered || lowerPay.needsWorkplace ? (
        <View style={styles.base} testID={`${testID}-lower-pay`}>
          <Text accessibilityRole="header" textStyle="heading.sm">
            {ZONE.lowerPay}
          </Text>
          {lowerPay.offered ? (
            <>
              <FormField label={ZONE.lowerPayFromAge} error={errors.lowerPayFromAge}>
                <WholeNumberInput
                  value={typed.lowerPayFromAge}
                  onValueChange={(value, text) =>
                    onType("lowerPayFromAge", typedFigure(value, text))
                  }
                  accessibilityLabel={ZONE.lowerPayFromAge}
                  testID={`${testID}-lower-pay-age`}
                />
              </FormField>
              <FormField label={ZONE.lowerPayYearly} error={errors.lowerPayYearly}>
                <CurrencyInput
                  value={typed.lowerPayYearly}
                  onValueChange={(value, text) =>
                    onType("lowerPayYearly", typedFigure(value, text))
                  }
                  accessibilityLabel={ZONE.lowerPayYearly}
                  testID={`${testID}-lower-pay-yearly`}
                />
              </FormField>
            </>
          ) : (
            <Text textStyle="body.sm" color="secondary">
              {ZONE.lowerPayNotOffered}
            </Text>
          )}
          {lowerPay.notes.map((note) => (
            <Text key={note} textStyle="body.sm" color="secondary" tabular>
              {note}
            </Text>
          ))}
        </View>
      ) : null}
      <OptionList
        label={ZONE.growthCase}
        options={growthOptions}
        value={values.growthCase}
        onChange={(next) => onChange("growthCase", next)}
        testID={`${testID}-growth-case`}
      />
      <OptionList
        label={ZONE.taxFreeCash}
        options={WITHDRAWAL_OPTIONS}
        value={values.withdrawalMethod}
        onChange={(next) => onChange("withdrawalMethod", next)}
        testID={`${testID}-tax-free-cash`}
      />
    </>
  );
}

/**
 * The what-if's outcome alone: the result, "Pot each year", "Counted towards retirement" and the
 * drawer, 16 apart. While an input is out of bounds the result, chart and drawer go; on a wide page
 * the result's place keeps web's empty prompt (`retirementWhatIfParts` decides it shows at all).
 */
function Outcome({
  scenario,
  values,
  errors,
  countedLine,
  hasWorkplace,
  workplaceSalaryNotSet,
  onOpenPension,
  wide,
  testID,
}: OutcomeProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const stacked = useLargeText();
  const { drawer, result } = scenario;
  const hasError = Object.values(errors).some(Boolean);
  // No figure for figures out of bounds: web's empty prompt in the result's place on a wide page.
  const figure = hasError ? undefined : scenario.resultFigure;
  const rows = [scenario.pensionRow, scenario.row].filter((row) => row !== undefined);
  return (
    <View style={styles.base} testID={`${testID}-results`}>
      {hasError && !wide ? null : (
        <View
          accessible
          accessibilityLabel={[
            scenario.resultLabel,
            figure ?? ZONE.resultEmpty,
            figure ? scenario.note : null,
            ...(figure ? rows.map((row) => `${row.label}, ${row.value}`) : []),
          ]
            .filter(Boolean)
            .join(", ")}
          style={styles.result}
          testID={`${testID}-result`}
        >
          <Text textStyle="label.md" color="secondary">
            {scenario.resultLabel}
          </Text>
          {figure ? (
            <>
              <Text textStyle="heading.md" tabular testID={`${testID}-outcome`}>
                {figure}
              </Text>
              <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-note`}>
                {scenario.note}
              </Text>
              {rows.map((row) => (
                <View
                  key={row.label}
                  style={stacked ? styles.rowStacked : styles.row}
                  testID={row === scenario.row ? `${testID}-row` : `${testID}-pension-row`}
                >
                  <Text textStyle="body.sm" wholeWords style={stacked ? null : styles.fill}>
                    {row.label}
                  </Text>
                  <Text textStyle="body.sm" tabular>
                    {row.value}
                  </Text>
                </View>
              ))}
            </>
          ) : (
            <Text color="secondary" testID={`${testID}-empty`}>
              {ZONE.resultEmpty}
            </Text>
          )}
        </View>
      )}
      {!hasError && scenario.finalSalaryLines.length > 0 ? (
        <View style={styles.result} testID={`${testID}-final-salary-lines`}>
          {scenario.finalSalaryLines.map((line, index) => (
            <Text key={`${index}-${line}`} textStyle="body.sm" color="secondary" tabular>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      {!hasError && scenario.spendingLines.length > 0 ? (
        <View style={styles.result} testID={`${testID}-spending-lines`}>
          {scenario.spendingLines.map((line) => (
            <Text key={line} textStyle="body.sm" color="secondary" tabular>
              {line}
            </Text>
          ))}
        </View>
      ) : null}
      {!hasError && result && scenario.showChart ? (
        <RetirementPotChart
          points={result.accumulation}
          growthCase={values.growthCase}
          testID={`${testID}-chart`}
        />
      ) : null}
      {countedLine ? (
        <View style={styles.section} testID={`${testID}-counted`}>
          <InfoTip term={COUNTED.title} body={COUNTED.info} testID={`${testID}-counted-info`}>
            <Text accessibilityRole="header" textStyle="heading.sm">
              {COUNTED.title}
            </Text>
          </InfoTip>
          <Text color="secondary" tabular>
            {countedLine}
          </Text>
        </View>
      ) : null}
      {!hasError && result && drawer ? (
        <CollapsibleDrawer
          label={ASSUMPTIONS.title}
          openLabel={ASSUMPTIONS.title}
          testID={`${testID}-assumptions`}
        >
          <View style={styles.section}>
            {[
              drawer.growthBandLine,
              ASSUMPTIONS.contributionBasis,
              ...drawer.incomeTaxNotes,
              ...drawer.pensionAccessNotes,
              ...drawer.finalSalaryNotes,
              ...drawer.lifetimeIsaNotes,
            ].map((line) => (
              <Text key={line} textStyle="body.sm" color="secondary" tabular>
                {line}
              </Text>
            ))}
            <Text textStyle="body.sm" color="secondary" tabular>
              {drawer.statePensionLine}
            </Text>
            {drawer.workplaceLine ? (
              <View>
                <Text textStyle="body.sm" color="secondary" tabular>
                  {drawer.workplaceLine}
                </Text>
                {drawer.workplaceLinkLabel ? (
                  <Button
                    label={drawer.workplaceLinkLabel}
                    variant="link"
                    size="sm"
                    accessibilityRole="link"
                    style={styles.link}
                    testID={`${testID}-pension-link`}
                    onPress={onOpenPension}
                  />
                ) : null}
              </View>
            ) : null}
            {!hasWorkplace && workplaceSalaryNotSet ? (
              <View testID={`${testID}-salary-not-set`}>
                <Text textStyle="body.sm" color="secondary">
                  {WORKPLACE_SALARY_NOT_SET_TEXT}
                </Text>
                <Button
                  label={ASSUMPTIONS.addSalary}
                  variant="link"
                  size="sm"
                  accessibilityRole="link"
                  style={styles.link}
                  testID={`${testID}-add-salary`}
                  onPress={onOpenPension}
                />
              </View>
            ) : null}
            {drawer.wholeYearNote ? (
              <Text textStyle="body.sm" color="secondary">
                {drawer.wholeYearNote}
              </Text>
            ) : null}
            <RetirementYearList drawer={drawer} testID={`${testID}-years`} />
          </View>
        </CollapsibleDrawer>
      ) : null}
    </View>
  );
}
