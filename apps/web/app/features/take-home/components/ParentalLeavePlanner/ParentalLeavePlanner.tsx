import {
  BEFORE_TAX_NOTE,
  beforeLeaveFigure,
  beforeLeaveLabel,
  LEAVE_ASSUMPTIONS,
  LEAVE_TYPE_NAME,
  leaveAnnouncement,
  leaveGuideLabel,
  leaveMonthDetail,
  leaveMonthName,
  leaveNote,
  leaveSummary,
  leaveTotals,
  PARENTAL_LEAVE,
  weeksHint,
} from "@flump/copy/parentalLeave";
import {
  defaultParentalLeaveChoices,
  leaveStartMonths,
  leaveTypesFor,
  parentalLeaveInputFrom,
  selectParentalLeavePlan,
  UK_LEAVE_TYPES,
  withLeaveType,
} from "@flump/finance-engine";
import type { ParentalLeaveChoices, ParentalLeavePlan, PayPage } from "@flump/finance-engine";
import {
  CollapsibleDrawer,
  controlProps,
  CurrencyInput,
  DataList,
  FormField,
  Heading,
  Money,
  PercentInput,
  ResultBlock,
  ScenarioZone,
  Select,
  SimulatorSplitLayout,
  Switch,
  VisuallyHidden,
  WholeNumberInput,
} from "@repo/ui";
import type { ResultBlockRow } from "@repo/ui";
import { useMemo, useState } from "react";
import type { FC } from "react";
import { Link } from "react-router";
import {
  assumptionList,
  monthsHeading,
  plannerColumn,
  plannerLink,
  plannerNote,
} from "./ParentalLeavePlanner.styles";

export interface ParentalLeavePlannerProps {
  /** The Income page's own saved figures: the plan starts from the same take-home pay. */
  page: PayPage;
  /** Today in the UK (ISO date): the months offered and the months left before leave. */
  today: string;
  /** Whether Savings goals are open to this person, for the link under the result. */
  goalsOpen: boolean;
}

/**
 * "Parental leave pay" (families feature 6): estimated take-home pay month by month during leave,
 * beside usual pay. A closed what-if under "Estimate a change": nothing typed is saved, sent or put
 * in the address, since it would tell someone about a pregnancy or an adoption. It never says
 * whether the person qualifies; GOV.UK is linked for that.
 */
export const ParentalLeavePlanner: FC<ParentalLeavePlannerProps> = ({ page, today, goalsOpen }) => {
  const { employmentType } = page.facts;
  const start = useMemo(
    () => defaultParentalLeaveChoices(employmentType, today),
    [employmentType, today],
  );
  const [changed, setChanged] = useState<ParentalLeaveChoices | null>(null);
  const choices = changed ?? start;
  const plan = useMemo(
    () => selectParentalLeavePlan(page, parentalLeaveInputFrom(choices), today),
    [page, choices, today],
  );
  return (
    <ScenarioZone
      announcement={changed ? leaveAnnouncement(plan) : undefined}
      collapsible
      id="parental-leave"
      intro={PARENTAL_LEAVE.intro}
      isModified={changed !== null}
      onReset={() => setChanged(null)}
      showLabel={PARENTAL_LEAVE.show}
      // The page's one notice sits after the zones.
      showNotice={false}
      summary={changed && plan ? leaveSummary(plan) : PARENTAL_LEAVE.summarySaved}
      title={PARENTAL_LEAVE.title}
    >
      <SimulatorSplitLayout
        content={<LeaveResult choices={choices} goalsOpen={goalsOpen} plan={plan} />}
        contentLabel="Illustration result"
        controls={
          <LeaveFields
            choices={choices}
            employmentType={employmentType}
            onChange={setChanged}
            today={today}
          />
        }
        controlsLabel="Illustration inputs"
      />
    </ScenarioZone>
  );
};

const LeaveFields: FC<{
  choices: ParentalLeaveChoices;
  employmentType: PayPage["facts"]["employmentType"];
  today: string;
  onChange: (choices: ParentalLeaveChoices) => void;
}> = ({ choices, employmentType, today, onChange }) => {
  const types = leaveTypesFor(employmentType);
  const type = UK_LEAVE_TYPES[choices.type];
  const setRun = (index: number, run: Partial<ParentalLeaveChoices["employerPay"][number]>) =>
    onChange({
      ...choices,
      employerPay: choices.employerPay.map((was, i) => (i === index ? { ...was, ...run } : was)),
    });
  return (
    <div className={plannerColumn()}>
      <FormField label={PARENTAL_LEAVE.type}>
        {(field) => (
          <Select
            {...controlProps(field)}
            onChange={(event) => {
              const next = types.find((id) => id === event.target.value);
              if (next) {
                onChange(withLeaveType(choices, next));
              }
            }}
            options={types.map((id) => ({ value: id, label: LEAVE_TYPE_NAME[id] }))}
            value={choices.type}
          />
        )}
      </FormField>
      <FormField hint={PARENTAL_LEAVE.startHint} label={PARENTAL_LEAVE.startMonth}>
        {(field) => (
          <Select
            {...controlProps(field)}
            onChange={(event) => onChange({ ...choices, startMonth: event.target.value })}
            options={leaveStartMonths(today).map((month) => ({
              value: month,
              label: leaveMonthName(month),
            }))}
            value={choices.startMonth}
          />
        )}
      </FormField>
      <FormField
        hint={weeksHint(type.maxWeeksPaid, type.maxWeeksOff)}
        label={PARENTAL_LEAVE.weeksOff}
      >
        {(field) => (
          <WholeNumberInput
            {...controlProps(field)}
            max={type.maxWeeksOff}
            onValueChange={(weeksOff) => onChange({ ...choices, weeksOff })}
            value={choices.weeksOff}
          />
        )}
      </FormField>
      {type.pay.kind === "allowance" ? (
        <FormField hint={PARENTAL_LEAVE.allowanceHint} label={PARENTAL_LEAVE.allowance}>
          {(field) => (
            <CurrencyInput
              {...controlProps(field)}
              min={0}
              onValueChange={(allowanceWeekly) => onChange({ ...choices, allowanceWeekly })}
              value={choices.allowanceWeekly}
            />
          )}
        </FormField>
      ) : (
        <Switch
          checked={choices.employerPaysMore}
          label={PARENTAL_LEAVE.employerPaysMore}
          onChange={(event) => onChange({ ...choices, employerPaysMore: event.target.checked })}
        />
      )}
      {type.pay.kind === "statutory" && choices.employerPaysMore ? (
        <>
          {choices.employerPay.map((run, i) => (
            // The two runs never move, so their place names them.
            <div className={plannerColumn()} key={PARENTAL_LEAVE.runWeeks(i + 1)}>
              <FormField label={PARENTAL_LEAVE.runWeeks(i + 1)}>
                {(field) => (
                  <WholeNumberInput
                    {...controlProps(field)}
                    max={type.maxWeeksOff}
                    onValueChange={(weeks) => setRun(i, { weeks })}
                    value={run.weeks}
                  />
                )}
              </FormField>
              <FormField label={PARENTAL_LEAVE.runPercent(i + 1)}>
                {(field) => (
                  <PercentInput
                    {...controlProps(field)}
                    max={100}
                    min={0}
                    onValueChange={(percent) => setRun(i, { percent })}
                    value={run.percent}
                  />
                )}
              </FormField>
            </div>
          ))}
          <Switch
            checked={choices.statutoryOnTop}
            hint={PARENTAL_LEAVE.onTopHint}
            label={PARENTAL_LEAVE.onTop}
            onChange={(event) => onChange({ ...choices, statutoryOnTop: event.target.checked })}
          />
        </>
      ) : null}
    </div>
  );
};

/** The headline figure's rows: the months left before leave, and any with no pay. */
function resultRows(plan: ParentalLeavePlan): Array<ResultBlockRow> {
  const rows: Array<ResultBlockRow> = [];
  if (plan.shortfallPerMonthBefore !== null) {
    rows.push({
      label: beforeLeaveLabel(plan.monthsBefore),
      value: beforeLeaveFigure(plan.shortfallPerMonthBefore),
    });
  }
  if (plan.monthsWithNoPay > 0) {
    rows.push({ label: PARENTAL_LEAVE.noPayLabel, value: String(plan.monthsWithNoPay) });
  }
  return rows;
}

const LeaveResult: FC<{
  choices: ParentalLeaveChoices;
  plan: ParentalLeavePlan | null;
  goalsOpen: boolean;
}> = ({ choices, plan, goalsOpen }) => {
  const [first, second] = plan ? resultRows(plan) : [];
  const short = plan !== null && plan.totals.shortfall > 0;
  return (
    <div className={plannerColumn()}>
      <ResultBlock
        emptyPrompt={PARENTAL_LEAVE.noWeeks}
        figure={
          plan ? (
            <Money fractionDigits={0} size="inherit" value={short ? plan.totals.shortfall : 0} />
          ) : null
        }
        id="parental-leave-outcome"
        label={plan && !short ? PARENTAL_LEAVE.noShortfall : PARENTAL_LEAVE.shortfall}
        note={plan ? leaveTotals(plan) : undefined}
        row={first && second ? [first, second] : first}
      />
      {plan ? (
        <>
          {plan.basis === "before-tax" ? <p className={plannerNote()}>{BEFORE_TAX_NOTE}</p> : null}
          {plan.notes.map((note) => (
            <p className={plannerNote()} key={leaveNote(note)}>
              {leaveNote(note)}
            </p>
          ))}
          <div>
            <Heading as="h3" className={monthsHeading()} id="parental-leave-months" size="sm">
              {PARENTAL_LEAVE.monthsHeading}
            </Heading>
            <DataList
              items={plan.months.map((month) => ({
                id: month.month,
                label: leaveMonthName(month.month),
                secondary: leaveMonthDetail(month),
                value: month.pay,
                valueProps: { fractionDigits: 0 },
              }))}
              labelledBy="parental-leave-months"
              noun={{ one: "month", other: "months" }}
            />
          </div>
        </>
      ) : null}
      <p className={plannerNote()}>{PARENTAL_LEAVE.qualify}</p>
      <a
        className={plannerLink()}
        href={UK_LEAVE_TYPES[choices.type].source}
        rel="noopener noreferrer"
        target="_blank"
      >
        {leaveGuideLabel(choices.type)}
        <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
      </a>
      {short && goalsOpen ? (
        <Link className={plannerLink()} to="/app/savings">
          {PARENTAL_LEAVE.goals}
        </Link>
      ) : null}
      <CollapsibleDrawer title={PARENTAL_LEAVE.assumptions} variant="quiet">
        <ul className={assumptionList()}>
          {LEAVE_ASSUMPTIONS.map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </CollapsibleDrawer>
    </div>
  );
};
