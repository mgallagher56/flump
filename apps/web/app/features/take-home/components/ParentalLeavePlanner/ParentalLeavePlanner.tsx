import { FIELD_ERRORS } from "@flump/copy/accountForms";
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
  weeksError,
  weeksHint,
} from "@flump/copy/parentalLeave";
import { zoneSummarySaved } from "@flump/copy/pay";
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
} from "@flump/finance-engine";
import type { ParentalLeaveChoices, ParentalLeavePlan, PayPage } from "@flump/finance-engine";
import {
  CollapsibleDrawer,
  controlProps,
  CurrencyInput,
  DataList,
  FormField,
  Heading,
  InfoTip,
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
import type { FormFieldControlState, ResultBlockRow } from "@repo/ui";
import { useMemo, useRef, useState } from "react";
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
  const [typed, setChanged] = useState<ParentalLeaveChoices | null>(null);
  const changed = keptLeaveChoices(typed, employmentType);
  // Each reset draws the fields afresh, so words they could not read go with the figures.
  const [resets, setResets] = useState(0);
  const choices = changed ?? start;
  const plan = useMemo(
    () => selectParentalLeavePlan(page, parentalLeaveInputFrom(choices), today),
    [page, choices, today],
  );
  return (
    <ScenarioZone
      announcement={
        changed ? leaveAnnouncement(plan, choices, employerPayToFinish(choices)) : undefined
      }
      collapsible
      hideLabel={PARENTAL_LEAVE.hide}
      id="parental-leave"
      intro={PARENTAL_LEAVE.intro}
      isModified={changed !== null}
      onReset={() => {
        setChanged(null);
        setResets((n) => n + 1);
      }}
      showLabel={PARENTAL_LEAVE.show}
      // The page's one notice sits after the zones.
      showNotice={false}
      summary={changed && plan ? leaveSummary(plan) : zoneSummarySaved(page.savedSalary)}
      title={PARENTAL_LEAVE.title}
    >
      <SimulatorSplitLayout
        content={<LeaveResult choices={choices} goalsOpen={goalsOpen} plan={plan} />}
        contentLabel={PARENTAL_LEAVE.result}
        controls={
          <LeaveFields
            choices={choices}
            employmentType={employmentType}
            key={`${employmentType}-${resets}`}
            onChange={setChanged}
            today={today}
          />
        }
        controlsLabel={PARENTAL_LEAVE.inputs}
      />
    </ScenarioZone>
  );
};

/** What a field says when it cannot use what was typed, and the handlers that keep track of it. */
function useUnusable() {
  const [unusable, setUnusable] = useState<ReadonlySet<string>>(new Set());
  // An input reports the text it cannot read, then null for the same change: that null is not a
  // cleared field, so it leaves the error up.
  const reported = useRef(false);
  const mark = (key: string, on: boolean) =>
    setUnusable((was) => new Set(on ? [...was, key] : [...was].filter((k) => k !== key)));
  return {
    /** Goes on an element around the inputs: each change starts with nothing reported. */
    onChangeCapture: () => {
      reported.current = false;
    },
    /** For a change that swaps or refills the fields: what was wrong before no longer applies. */
    clear: () => setUnusable(new Set()),
    error: (key: string, words: string) => (unusable.has(key) ? words : undefined),
    on: (key: string, apply: (value: number | null) => void) => ({
      onInvalid: () => {
        reported.current = true;
        mark(key, true);
      },
      onValueChange: (value: number | null) => {
        mark(key, reported.current && value === null);
        apply(value);
      },
    }),
  };
}

/** A field's help sits behind an "i" beside its label, and is read out with the field. */
const tip = (id: string, term: string, words: string) => (
  <InfoTip descriptionId={id} term={term}>
    {words}
  </InfoTip>
);
const withTip = (field: FormFieldControlState, id: string) => ({
  ...controlProps(field),
  "aria-describedby": [id, field.describedBy].filter(Boolean).join(" "),
});
const START_INFO_ID = "parental-leave-start-info";
const WEEKS_INFO_ID = "parental-leave-weeks-info";
const ALLOWANCE_INFO_ID = "parental-leave-allowance-info";

const LeaveFields: FC<{
  choices: ParentalLeaveChoices;
  employmentType: PayPage["facts"]["employmentType"];
  today: string;
  onChange: (choices: ParentalLeaveChoices) => void;
}> = ({ choices, employmentType, today, onChange }) => {
  const types = leaveTypesFor(employmentType);
  const type = UK_LEAVE_TYPES[choices.type];
  const unusable = useUnusable();
  const setRun = (index: number, run: Partial<ParentalLeaveChoices["employerPay"][number]>) =>
    onChange({
      ...choices,
      employerPay: choices.employerPay.map((was, i) => (i === index ? { ...was, ...run } : was)),
    });
  return (
    <div className={plannerColumn()} onChangeCapture={unusable.onChangeCapture}>
      <FormField label={PARENTAL_LEAVE.type}>
        {(field) => (
          <Select
            {...controlProps(field)}
            onChange={(event) => {
              const next = types.find((id) => id === event.target.value);
              if (next) {
                unusable.clear();
                onChange(withLeaveType(choices, next));
              }
            }}
            options={types.map((id) => ({ value: id, label: LEAVE_TYPE_NAME[id] }))}
            value={choices.type}
          />
        )}
      </FormField>
      <FormField
        label={PARENTAL_LEAVE.startMonth}
        labelAddon={tip(START_INFO_ID, PARENTAL_LEAVE.startMonth, PARENTAL_LEAVE.startHint)}
      >
        {(field) => (
          <Select
            {...withTip(field, START_INFO_ID)}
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
        error={unusable.error("weeksOff", weeksError(type.maxWeeksOff))}
        label={PARENTAL_LEAVE.weeksOff}
        labelAddon={tip(
          WEEKS_INFO_ID,
          PARENTAL_LEAVE.weeksOff,
          weeksHint(type.maxWeeksPaid, type.maxWeeksOff),
        )}
      >
        {(field) => (
          <WholeNumberInput
            {...withTip(field, WEEKS_INFO_ID)}
            {...unusable.on("weeksOff", (weeksOff) => onChange({ ...choices, weeksOff }))}
            max={type.maxWeeksOff}
            value={choices.weeksOff}
          />
        )}
      </FormField>
      {type.pay.kind === "allowance" ? (
        <FormField
          error={unusable.error("allowance", FIELD_ERRORS.amount)}
          label={PARENTAL_LEAVE.allowance}
          labelAddon={tip(
            ALLOWANCE_INFO_ID,
            PARENTAL_LEAVE.allowance,
            PARENTAL_LEAVE.allowanceHint,
          )}
        >
          {(field) => (
            <CurrencyInput
              {...withTip(field, ALLOWANCE_INFO_ID)}
              {...unusable.on("allowance", (allowanceWeekly) =>
                onChange({ ...choices, allowanceWeekly }),
              )}
              min={0}
              value={choices.allowanceWeekly}
            />
          )}
        </FormField>
      ) : (
        <Switch
          checked={choices.employerPaysMore}
          label={PARENTAL_LEAVE.employerPaysMore}
          onChange={(event) => {
            unusable.clear();
            onChange({ ...choices, employerPaysMore: event.target.checked });
          }}
        />
      )}
      {type.pay.kind === "statutory" && choices.employerPaysMore ? (
        <>
          {choices.employerPay.map((run, i) => (
            // The two runs never move, so their place names them.
            <div className={plannerColumn()} key={PARENTAL_LEAVE.runWeeks(i + 1)}>
              <FormField
                error={unusable.error(`weeks-${i}`, weeksError(type.maxWeeksOff))}
                label={PARENTAL_LEAVE.runWeeks(i + 1)}
              >
                {(field) => (
                  <WholeNumberInput
                    {...controlProps(field)}
                    {...unusable.on(`weeks-${i}`, (weeks) => setRun(i, { weeks }))}
                    max={type.maxWeeksOff}
                    value={run.weeks}
                  />
                )}
              </FormField>
              <FormField
                error={unusable.error(`percent-${i}`, PARENTAL_LEAVE.percentError)}
                label={PARENTAL_LEAVE.runPercent(i + 1)}
              >
                {(field) => (
                  <PercentInput
                    {...controlProps(field)}
                    {...unusable.on(`percent-${i}`, (percent) => setRun(i, { percent }))}
                    max={100}
                    min={0}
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
  const headline = plan ? leaveHeadline(plan) : null;
  return (
    <div className={plannerColumn()}>
      <ResultBlock
        emptyPrompt={leavePrompt(choices)}
        figure={
          headline ? <Money fractionDigits={0} size="inherit" value={headline.amount} /> : null
        }
        id="parental-leave-outcome"
        label={headline?.label ?? PARENTAL_LEAVE.title}
        note={plan ? leaveTotals(plan) : undefined}
        row={first && second ? [first, second] : first}
      />
      {/* Always beside the figures (advice policy v1.3), so above the months, never behind them. */}
      <p className={plannerNote()}>{PARENTAL_LEAVE.qualify}</p>
      <a
        className={plannerLink()}
        href={UK_LEAVE_TYPES[choices.type].eligibility}
        rel="noopener noreferrer"
        target="_blank"
      >
        {leaveGuideLabel(choices.type)}
        <VisuallyHidden> (opens in a new tab)</VisuallyHidden>
      </a>
      {plan ? (
        <>
          {employerPayToFinish(choices) ? (
            <p className={plannerNote()}>{PARENTAL_LEAVE.employerPayToFinish}</p>
          ) : null}
          {plan.notes.map((note) => (
            <p className={plannerNote()} key={leaveNote(note)}>
              {leaveNote(note)}
            </p>
          ))}
          <div>
            <Heading as="h3" className={monthsHeading()} id="parental-leave-months" size="sm">
              {leaveMonthsHeading(plan)}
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
      {goalsOpen ? (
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
