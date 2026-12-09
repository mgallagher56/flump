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
import { View } from "react-native";
import { ASSUMPTIONS, COUNTED, ZONE } from "../../copy/retirement";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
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
export type RetirementInputKey = "retirementAge" | "planToAge" | "employeePercent" | "extraMonthly";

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

/**
 * The Retirement what-if (E12 S21), web's inputs as typed figures (ruling 2) over the saved plan:
 * retirement age, plan to age, the contribution (a percentage in half steps with the pay that
 * counts switch, or extra pounds a month), the growth case and how tax-free cash is taken. Then the
 * result with its note and the State Pension age row, "Pot each year", "Counted towards
 * retirement" and the drawer "Assumptions, pots and year by year". Every figure and sentence is the
 * engine's, passed in. It holds scenario state only: nothing here saves or sends anything, and no
 * hero or strip figure reads it.
 */
export function RetirementWhatIf({
  scenario,
  values,
  caseLabels,
  hasWorkplace,
  typed,
  errors,
  onType,
  onChange,
  countedLine,
  workplaceSalaryNotSet,
  onOpenPension,
  testID = "retirement-what-if",
}: RetirementWhatIfProps) {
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
  const { drawer, result } = scenario;
  const hasError = Object.values(errors).some(Boolean);
  const growthOptions = RETIREMENT_GROWTH_CASES.map((c) => ({ value: c, label: caseLabels[c] }));
  return (
    <View style={styles.base} testID={testID}>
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
      {hasError ? null : (
        <View
          accessible
          accessibilityLabel={[
            scenario.resultLabel,
            scenario.resultFigure ?? ZONE.resultEmpty,
            scenario.resultFigure ? scenario.note : null,
            scenario.resultFigure && scenario.row
              ? `${scenario.row.label}, ${scenario.row.value}`
              : null,
          ]
            .filter(Boolean)
            .join(", ")}
          style={styles.result}
          testID={`${testID}-result`}
        >
          <Text textStyle="label.md" color="secondary">
            {scenario.resultLabel}
          </Text>
          {scenario.resultFigure ? (
            <>
              <Text textStyle="heading.md" tabular testID={`${testID}-outcome`}>
                {scenario.resultFigure}
              </Text>
              <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-note`}>
                {scenario.note}
              </Text>
              {scenario.row ? (
                <View style={styles.row} testID={`${testID}-row`}>
                  <Text textStyle="body.sm" style={styles.fill}>
                    {scenario.row.label}
                  </Text>
                  <Text textStyle="body.sm" tabular>
                    {scenario.row.value}
                  </Text>
                </View>
              ) : null}
            </>
          ) : (
            <Text color="secondary" testID={`${testID}-empty`}>
              {ZONE.resultEmpty}
            </Text>
          )}
        </View>
      )}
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
            {[drawer.growthBandLine, ASSUMPTIONS.contributionBasis, ...drawer.incomeTaxNotes].map(
              (line) => (
                <Text key={line} textStyle="body.sm" color="secondary" tabular>
                  {line}
                </Text>
              ),
            )}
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
            <RetirementYearList drawer={drawer} testID={`${testID}-years`} />
          </View>
        </CollapsibleDrawer>
      ) : null}
    </View>
  );
}
