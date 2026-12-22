import {
  beforeLeaveFigure,
  beforeLeaveLabel,
  LEAVE_ASSUMPTIONS,
  LEAVE_TYPE_NAME,
  leaveAnnouncement,
  leaveGuideLabel,
  leaveHeadline,
  leaveMonthDetail,
  leaveMonthName,
  leaveMonthsHeading,
  leaveNote,
  leavePrompt,
  leaveSummary,
  leaveTotals,
  PARENTAL_LEAVE,
  weeksHint,
} from "@flump/copy/parentalLeave";
import { ZONE, zoneSummarySaved } from "@flump/copy/pay";
import {
  defaultParentalLeaveChoices,
  employerPayToFinish,
  keptLeaveChoices,
  leaveStartMonths,
  leaveTypesFor,
  parentalLeaveInputFrom,
  selectParentalLeavePlan,
  UK_LEAVE_TYPES,
  withLeaveType,
} from "@flump/finance-engine/pay";
import type { ParentalLeaveChoices, ParentalLeavePlan, PayPage } from "@flump/finance-engine/pay";
import { useMemo, useState } from "react";
import { Linking, View } from "react-native";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { CurrencyInput } from "../CurrencyInput/CurrencyInput";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { formatWholePounds } from "../Money/Money";
import { PercentInput } from "../PercentInput/PercentInput";
import { ScenarioZone } from "../ScenarioZone/ScenarioZone";
import { SelectField } from "../SelectField/SelectField";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { unreadableError, useUnreadable } from "../ToolInputs/ToolInputs";
import { ToolOutcome } from "../ToolOutcome/ToolOutcome";
import type { ToolFigure } from "../ToolOutcome/ToolOutcome";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./ParentalLeavePlanner.styles";

/** Months shown at once; a longer leave keeps the later ones a press away (web's list limit). */
const MONTHS_SHOWN = 8;

export interface ParentalLeavePlannerProps {
  /** The Income tab's own saved figures: the plan starts from the same take-home pay. */
  page: PayPage;
  /** Today in the UK (ISO date): the months offered and the months left before leave. */
  today: string;
  /** Opens Savings, where goals are. Left out while Savings goals are not open to the person. */
  onOpenSavings?: () => void;
  /** Defaults to "parental-leave". */
  testID?: string;
}

/**
 * Web's `ParentalLeavePlanner`: estimated take-home pay month by month during leave, beside usual
 * pay, closed under "Estimate a change". Nothing typed is saved or sent, since it would tell
 * someone about a pregnancy or an adoption. It never says whether the person qualifies; GOV.UK is
 * linked for that. Every figure is the engine's (`selectParentalLeavePlan`).
 */
export function ParentalLeavePlanner({
  page,
  today,
  onOpenSavings,
  testID = "parental-leave",
}: ParentalLeavePlannerProps) {
  const { employmentType } = page.facts;
  const start = useMemo(
    () => defaultParentalLeaveChoices(employmentType, today),
    [employmentType, today],
  );
  const [typed, setChanged] = useState<ParentalLeaveChoices | null>(null);
  const changed = keptLeaveChoices(typed, employmentType);
  const choices = changed ?? start;
  const plan = useMemo(
    () => selectParentalLeavePlan(page, parentalLeaveInputFrom(choices), today),
    [page, choices, today],
  );
  return (
    <ScenarioZone
      title={PARENTAL_LEAVE.title}
      intro={PARENTAL_LEAVE.intro}
      collapsible
      showLabel={PARENTAL_LEAVE.show}
      hideLabel={PARENTAL_LEAVE.hide}
      summary={changed && plan ? leaveSummary(plan) : zoneSummarySaved(page.savedSalary)}
      isModified={changed !== null}
      onReset={() => setChanged(null)}
      announcement={changed ? leaveAnnouncement(plan, choices, employerPayToFinish(choices)) : ""}
      noticeLead={ZONE.unverifiedBanner}
      result={
        <LeaveResult choices={choices} plan={plan} onOpenSavings={onOpenSavings} testID={testID} />
      }
      testID={testID}
    >
      <LeaveFields
        choices={choices}
        employmentType={employmentType}
        today={today}
        onChange={setChanged}
        testID={testID}
      />
    </ScenarioZone>
  );
}

function LeaveFields({
  choices,
  employmentType,
  today,
  onChange,
  testID,
}: {
  choices: ParentalLeaveChoices;
  employmentType: PayPage["facts"]["employmentType"];
  today: string;
  onChange: (choices: ParentalLeaveChoices) => void;
  testID: string;
}) {
  const type = UK_LEAVE_TYPES[choices.type];
  const unreadable = useUnreadable(
    { weeksOff: choices.weeksOff, allowance: choices.allowanceWeekly },
    { blankWhileUnread: true },
  );
  const holdWeeks = (value: number) => Math.min(value, type.maxWeeksOff);
  return (
    <>
      <FormField label={PARENTAL_LEAVE.type}>
        <SelectField
          label={PARENTAL_LEAVE.type}
          options={leaveTypesFor(employmentType).map((id) => ({
            value: id,
            label: LEAVE_TYPE_NAME[id],
          }))}
          value={choices.type}
          onChange={(next) => {
            // The weeks are refilled and the allowance field may go, so what was wrong goes too.
            unreadable.clear();
            onChange(withLeaveType(choices, next));
          }}
          testID={`${testID}-type`}
        />
      </FormField>
      <FormField label={PARENTAL_LEAVE.startMonth} hint={PARENTAL_LEAVE.startHint}>
        <SelectField
          label={PARENTAL_LEAVE.startMonth}
          options={leaveStartMonths(today).map((month) => ({
            value: month,
            label: leaveMonthName(month),
          }))}
          value={choices.startMonth}
          onChange={(startMonth) => onChange({ ...choices, startMonth })}
          testID={`${testID}-start`}
        />
      </FormField>
      <FormField
        label={PARENTAL_LEAVE.weeksOff}
        hint={weeksHint(type.maxWeeksPaid, type.maxWeeksOff)}
        error={unreadable.has("weeksOff") ? unreadableError("whole") : null}
      >
        <WholeNumberInput
          value={choices.weeksOff}
          accessibilityLabel={PARENTAL_LEAVE.weeksOff}
          holdOnBlur={holdWeeks}
          onValueChange={unreadable.read("weeksOff", (weeksOff: number | null) =>
            onChange({ ...choices, weeksOff }),
          )}
          testID={`${testID}-weeks`}
        />
      </FormField>
      {type.pay.kind === "allowance" ? (
        <FormField
          label={PARENTAL_LEAVE.allowance}
          hint={PARENTAL_LEAVE.allowanceHint}
          error={unreadable.has("allowance") ? unreadableError("money") : null}
        >
          <CurrencyInput
            value={choices.allowanceWeekly}
            accessibilityLabel={PARENTAL_LEAVE.allowance}
            onValueChange={unreadable.read("allowance", (allowanceWeekly: number | null) =>
              onChange({ ...choices, allowanceWeekly }),
            )}
            testID={`${testID}-allowance`}
          />
        </FormField>
      ) : (
        <Switch
          label={PARENTAL_LEAVE.employerPaysMore}
          value={choices.employerPaysMore}
          onValueChange={(employerPaysMore) => onChange({ ...choices, employerPaysMore })}
          testID={`${testID}-employer`}
        />
      )}
      {type.pay.kind === "statutory" && choices.employerPaysMore ? (
        <>
          {choices.employerPay.map((run, i) => (
            <EmployerRun
              // The two runs never move, so their place names them.
              key={PARENTAL_LEAVE.runWeeks(i + 1)}
              place={i + 1}
              run={run}
              holdWeeks={holdWeeks}
              onChange={(next) =>
                onChange({
                  ...choices,
                  employerPay: choices.employerPay.map((was, j) => (j === i ? next : was)),
                })
              }
              testID={`${testID}-run-${i + 1}`}
            />
          ))}
          <Switch
            label={PARENTAL_LEAVE.onTop}
            hint={PARENTAL_LEAVE.onTopHint}
            value={choices.statutoryOnTop}
            onValueChange={(statutoryOnTop) => onChange({ ...choices, statutoryOnTop })}
            testID={`${testID}-on-top`}
          />
        </>
      ) : null}
    </>
  );
}

type Run = ParentalLeaveChoices["employerPay"][number];

/** One stretch of the employer's own scheme: its weeks, and the share of usual pay in them. */
function EmployerRun({
  place,
  run,
  holdWeeks,
  onChange,
  testID,
}: {
  place: number;
  run: Run;
  holdWeeks: (value: number) => number;
  onChange: (run: Run) => void;
  testID: string;
}) {
  const unreadable = useUnreadable(
    { weeks: run.weeks, percent: run.percent },
    { blankWhileUnread: true },
  );
  const weeksLabel = PARENTAL_LEAVE.runWeeks(place);
  const percentLabel = PARENTAL_LEAVE.runPercent(place);
  return (
    <>
      <FormField
        label={weeksLabel}
        error={unreadable.has("weeks") ? unreadableError("whole") : null}
      >
        <WholeNumberInput
          value={run.weeks}
          accessibilityLabel={weeksLabel}
          holdOnBlur={holdWeeks}
          onValueChange={unreadable.read("weeks", (weeks: number | null) =>
            onChange({ ...run, weeks }),
          )}
          testID={`${testID}-weeks`}
        />
      </FormField>
      <FormField
        label={percentLabel}
        error={unreadable.has("percent") ? unreadableError("percent") : null}
      >
        <PercentInput
          value={run.percent}
          accessibilityLabel={percentLabel}
          holdOnBlur={(value) => Math.min(value, 100)}
          onValueChange={unreadable.read("percent", (percent: number | null) =>
            onChange({ ...run, percent }),
          )}
          testID={`${testID}-percent`}
        />
      </FormField>
    </>
  );
}

/** The figures under the headline: the months left before leave, and any with no pay. */
function supportingFigures(
  plan: ParentalLeavePlan,
): readonly [] | readonly [ToolFigure] | readonly [ToolFigure, ToolFigure] {
  const before: ToolFigure | null =
    plan.shortfallPerMonthBefore === null
      ? null
      : {
          label: beforeLeaveLabel(plan.monthsBefore),
          value: { kind: "text", text: beforeLeaveFigure(plan.shortfallPerMonthBefore) },
        };
  const unpaid: ToolFigure | null =
    plan.monthsWithNoPay === 0
      ? null
      : {
          label: PARENTAL_LEAVE.noPayLabel,
          value: { kind: "text", text: String(plan.monthsWithNoPay) },
        };
  if (before && unpaid) {
    return [before, unpaid];
  }
  const one = before ?? unpaid;
  return one ? [one] : [];
}

function LeaveResult({
  choices,
  plan,
  onOpenSavings,
  testID,
}: {
  choices: ParentalLeaveChoices;
  plan: ParentalLeavePlan | null;
  onOpenSavings?: () => void;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { eligibility } = UK_LEAVE_TYPES[choices.type];
  const headline = plan ? leaveHeadline(plan) : null;
  const rows =
    plan?.months.map((month) => ({
      id: month.month,
      label: leaveMonthName(month.month),
      figure: formatWholePounds(month.pay),
      note: leaveMonthDetail(month),
    })) ?? [];
  const later = rows.slice(MONTHS_SHOWN);
  // Held here, since the drawer goes while a retyped number of weeks is short ("5" on the way to
  // "52"), and comes back as the person left it.
  const [laterOpen, setLaterOpen] = useState(false);
  return (
    <View style={styles.results}>
      <ToolOutcome
        headline={
          plan && headline
            ? {
                label: headline.label,
                value: { kind: "money", amount: headline.amount },
                caption: leaveTotals(plan),
              }
            : {
                label: PARENTAL_LEAVE.title,
                value: { kind: "text", text: leavePrompt(choices) },
              }
        }
        supporting={plan ? supportingFigures(plan) : []}
        testID={`${testID}-outcome`}
      />
      {/* Always beside the figures (advice policy v1.3), so above the months, never behind them. */}
      <Text textStyle="body.sm" color="secondary">
        {PARENTAL_LEAVE.qualify}
      </Text>
      <Button
        label={leaveGuideLabel(choices.type)}
        variant="link"
        size="sm"
        accessibilityRole="link"
        style={styles.link}
        testID={`${testID}-guide`}
        onPress={() => void Linking.openURL(eligibility)}
      />
      {plan && employerPayToFinish(choices) ? (
        <Text textStyle="body.sm" color="secondary">
          {PARENTAL_LEAVE.employerPayToFinish}
        </Text>
      ) : null}
      {plan?.notes.map((note) => (
        <Text key={leaveNote(note)} textStyle="body.sm" color="secondary" tabular>
          {leaveNote(note)}
        </Text>
      ))}
      {plan ? (
        <DataList
          caption={leaveMonthsHeading(plan)}
          captionHeading
          rows={rows.slice(0, MONTHS_SHOWN)}
          testID={`${testID}-months`}
        />
      ) : null}
      {later.length > 0 ? (
        <CollapsibleDrawer
          label={PARENTAL_LEAVE.showAllMonths}
          openLabel={PARENTAL_LEAVE.hideLaterMonths}
          open={laterOpen}
          onOpenChange={setLaterOpen}
          testID={`${testID}-later`}
        >
          <DataList rows={later} testID={`${testID}-later-months`} />
        </CollapsibleDrawer>
      ) : null}
      {onOpenSavings ? (
        <Button
          label={PARENTAL_LEAVE.goals}
          variant="link"
          size="sm"
          accessibilityRole="link"
          style={styles.link}
          testID={`${testID}-goals`}
          onPress={onOpenSavings}
        />
      ) : null}
      <CollapsibleDrawer
        label={PARENTAL_LEAVE.assumptions}
        openLabel={PARENTAL_LEAVE.assumptions}
        testID={`${testID}-assumptions`}
      >
        {LEAVE_ASSUMPTIONS.map((line) => (
          <Text key={line} textStyle="body.sm" color="secondary">
            {line}
          </Text>
        ))}
      </CollapsibleDrawer>
    </View>
  );
}
