import {
  asAtTaxYear,
  CHANGE_ROWS,
  methodNote,
  OWN_PENSION,
  pounds,
  reliefSentence,
  signedMonthly,
  TAKE_HOME,
  ZONE,
} from "@flump/copy/pension";
import { potChangeBasis, potChangeLabel, potChangeValue } from "@flump/copy/pensionPot";
import type {
  ContributionChange,
  ContributionChangeRowKey,
  UkTaxYearContext,
} from "@flump/finance-engine/pension";
import { useMemo } from "react";
import { View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { Card } from "../Card/Card";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { FormField } from "../FormField/FormField";
import { InfoTip } from "../InfoTip/InfoTip";
import { PercentInput } from "../PercentInput/PercentInput";
import { SimulatorSplitLayout } from "../SimulatorSplitLayout/SimulatorSplitLayout";
import { StatusBadge } from "../StatusBadge/StatusBadge";
import { TaxRatesStatusBanner } from "../TaxRatesStatusBanner/TaxRatesStatusBanner";
import { Text } from "../Text/Text";
import { unreadableError, useUnreadable } from "../ToolInputs/ToolInputs";
import { createStyles } from "./ContributionWhatIf.styles";

export interface ContributionWhatIfProps {
  /**
   * What the input takes: a percentage of salary, or for a self-employed person the pounds a month
   * they pay into their own pension. Defaults to "percent".
   */
  unit?: "percent" | "pounds";
  /** The typed contribution in that unit, or null while blank or unreadable. */
  contribution: number | null;
  onContributionChange: (contribution: number | null, text: string) => void;
  /** What is wrong with what was typed (outside what the input takes), or null. */
  inputError?: string | null;
  /**
   * The engine's helper under the input: the pounds a month, then "Edited. Not saved.". Left out
   * while the input holds no figure it can take.
   */
  inputHelper?: string;
  /** The engine's `selectContributionChange` for the illustrated contribution. */
  change: ContributionChange;
  /** The engine's tax year context, for the rates banner beside a result. */
  ratesContext: Pick<UkTaxYearContext, "calendarYear" | "kind">;
  /** Where the missing facts are added: Pay's Edit pay details sheet in the app. */
  profileLink: { label: string; accessibilityLabel?: string; onPress: () => void };
  /** Defaults to "contribution-what-if". */
  testID?: string;
}

const ROW_ORDER: ReadonlyArray<ContributionChangeRowKey> = [
  "incomeTax",
  "nationalInsurance",
  "studentLoan",
  "hicbc",
];

/**
 * The contribution what-if, as web's `PensionContributionScenario` input and its
 * `PensionTakeHomeEffect` (E12 S12): a typed percentage in place of web's slider (ruling 5), then
 * one outcome. Missing facts say what to add, a year with no published rates says so in one line in
 * place of a figure (never £0), the saved rate reads "No change", and a change shows the take-home
 * pay a month with its tax year badge, what reaches the pension, what it could come to in the pot, the relief sentence and the parts
 * behind "Show details". On a wide page the input sits in 4 twelfths beside the outcome, as web's
 * (`controlsSpan={4}`). Every figure is the engine's, passed in. Only the Pension screen uses it:
 * Retirement (S21) has its own what-if (`RetirementWhatIf`). Typing here saves and sends nothing.
 * While the input holds something it cannot take, its error stands alone: an outcome beside it
 * would be for a figure the person never meant.
 */
export function ContributionWhatIf({
  unit = "percent",
  contribution,
  onContributionChange,
  inputError = null,
  inputHelper,
  change,
  ratesContext,
  profileLink,
  testID = "contribution-what-if",
}: ContributionWhatIfProps) {
  const unreadable = useUnreadable({ contribution }, { blankWhileUnread: true });
  const inPounds = unit === "pounds";
  const inputLabel = inPounds ? OWN_PENSION.input : ZONE.input;
  const error = unreadable.has("contribution")
    ? unreadableError(inPounds ? "money" : "percent", 1)
    : inputError;
  const input = {
    value: contribution,
    onValueChange: unreadable.read("contribution", onContributionChange),
    accessibilityLabel: inputLabel,
    testID: `${testID}-input`,
  };
  // Web's `PensionContributionScenario` split: the contribution in 4 twelfths beside the take-home
  // outcome in 8 on a wide page; stacked 12 apart, as before, anywhere else. One tree throughout.
  return (
    <SimulatorSplitLayout
      controls={
        <>
          <Text textStyle="body.sm" color="secondary">
            {inPounds ? OWN_PENSION.inputHint : ZONE.inputHint}
          </Text>
          <FormField label={inputLabel} hint={inputHelper} error={error}>
            {inPounds ? <CurrencyInput {...input} /> : <PercentInput {...input} decimals={1} />}
          </FormField>
        </>
      }
      results={
        error ? null : (
          <Outcome
            change={change}
            ratesContext={ratesContext}
            profileLink={profileLink}
            testID={`${testID}-result`}
          />
        )
      }
      controlsSpan={4}
      gap="3"
      testID={testID}
    />
  );
}

function Outcome({
  change,
  ratesContext,
  profileLink,
  testID,
}: Pick<ContributionWhatIfProps, "change" | "ratesContext" | "profileLink"> & { testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  if (change.missing.length > 0) {
    return (
      <View style={styles.note} testID={testID}>
        <Text color="secondary">{TAKE_HOME.missing}</Text>
        <Button
          label={profileLink.label}
          accessibilityLabel={profileLink.accessibilityLabel}
          // It moves to Pay's sheet: a link, as ListRow documents for controls that move.
          accessibilityRole="link"
          variant="link"
          size="sm"
          style={styles.link}
          testID={`${testID}-profile`}
          onPress={profileLink.onPress}
        />
      </View>
    );
  }
  if (change.refusalNotice) {
    // Refused, never carried forward: one quiet line in place of the outcome.
    return (
      <Text color="secondary" testID={testID}>
        {change.refusalNotice}
      </Text>
    );
  }
  const { result, figures } = change;
  if (!result || !figures) {
    // At the saved contribution the outcome still reads as an outcome: "No change", in words.
    return (
      <Card testID={testID}>
        <Text textStyle="label.md" color="secondary">
          {TAKE_HOME.outcomeLabel}
        </Text>
        <Text testID={`${testID}-no-change`}>{TAKE_HOME.noChangeValue}</Text>
        <Text textStyle="body.sm" color="secondary">
          {change.cappedNote ?? TAKE_HOME.noChange}
        </Text>
      </Card>
    );
  }
  const { before } = result;
  const rows = ROW_ORDER.filter((key) => figures.rowKeys.includes(key));
  const takeHome = signedMonthly(figures.takeHomeMonthly);
  const reaches = signedMonthly(figures.pensionMonthly);
  const note = [
    reliefSentence(figures.reliefMonthly, figures.method),
    potChangeBasis,
    ...change.notes,
    ...(change.cappedNote ? [change.cappedNote] : []),
  ].join(" ");
  return (
    <View style={styles.outcome} testID={testID}>
      <TaxRatesStatusBanner
        rates={{
          calendarYear: ratesContext.calendarYear,
          ratesYear: before.ratesYear,
          isFallback: before.isFallback,
          kind: ratesContext.kind,
        }}
        testID={`${testID}-rates`}
      />
      <Card>
        <View style={styles.labelRow}>
          <Text textStyle="label.md" color="secondary">
            {TAKE_HOME.outcomeLabel}
          </Text>
          <StatusBadge label={asAtTaxYear(before.ratesYear)} testID={`${testID}-year`} />
        </View>
        <View
          accessible
          accessibilityLabel={`${TAKE_HOME.outcomeLabel}, ${takeHome.replace(/^-/, "minus ").replace(/^\+/, "plus ")}`}
          testID={`${testID}-take-home`}
        >
          <Text textStyle="heading.md" tabular>
            {takeHome}
          </Text>
        </View>
        <View
          accessible
          accessibilityLabel={`${TAKE_HOME.reachesPension}, ${reaches.replace(/^-/, "minus ").replace(/^\+/, "plus ")}`}
          style={styles.row}
          testID={`${testID}-pension`}
        >
          <Text textStyle="body.sm" color="secondary">
            {TAKE_HOME.reachesPension}
          </Text>
          <Text tabular>{reaches}</Text>
        </View>
        <View
          accessible
          accessibilityLabel={`${potChangeLabel}, ${potChangeValue(figures.potChange)}`}
          style={styles.row}
          testID={`${testID}-pot`}
        >
          <Text textStyle="body.sm" color="secondary">
            {potChangeLabel}
          </Text>
          <Text tabular>{potChangeValue(figures.potChange)}</Text>
        </View>
        <Text textStyle="body.sm" color="secondary" tabular testID={`${testID}-relief`}>
          {note}
        </Text>
        {/* How the change is paid sits behind the "i", as web's (owner item 23). */}
        <InfoTip
          term={TAKE_HOME.methodTerm}
          body={methodNote(figures.method)}
          testID={`${testID}-method`}
        >
          <Text textStyle="body.sm" color="secondary">
            {TAKE_HOME.methodTerm}
          </Text>
        </InfoTip>
      </Card>
      {rows.length > 0 ? (
        <CollapsibleDrawer
          label={TAKE_HOME.showDetails}
          openLabel={TAKE_HOME.hideDetails}
          testID={`${testID}-details`}
        >
          <View style={styles.table} testID={`${testID}-table`}>
            <Text textStyle="label.md" accessibilityRole="header">
              {TAKE_HOME.tableTitle}
            </Text>
            {rows.map((key) => (
              <View
                key={key}
                accessible
                accessibilityLabel={`${CHANGE_ROWS[key]}, ${TAKE_HOME.changeColumn}, ${pounds(result.components[key]).replace(/^-/, "minus ")}`}
                style={styles.tableRow}
                testID={`${testID}-row-${key}`}
              >
                <Text style={styles.tableLabel}>{CHANGE_ROWS[key]}</Text>
                <Text tabular>{pounds(result.components[key])}</Text>
              </View>
            ))}
          </View>
        </CollapsibleDrawer>
      ) : null}
    </View>
  );
}
