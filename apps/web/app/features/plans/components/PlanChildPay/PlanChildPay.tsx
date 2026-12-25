import {
  LEAVE_ASSUMPTIONS,
  LEAVE_TYPE_NAME,
  leaveGuideLabel,
  leaveMonthDetail,
  leaveMonthName,
  leaveMonthsHeading,
  leaveNote,
  PARENTAL_LEAVE,
} from "@flump/copy/parentalLeave";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_HAVE_CHILD as COPY } from "@flump/copy/planAChangeForms";
import { UK_LEAVE_TYPES } from "@flump/finance-engine/pay";
import type { ParentalLeavePlan } from "@flump/finance-engine/pay";
import {
  childLeaveTypes,
  childPayAssumptions,
  isChildPayTyped,
  joinsChildPayMonths,
  maxChildWeeksOff,
  withChildLeaveType,
  withChildPayLine,
} from "@flump/finance-engine/plans";
import type {
  ChildLeave,
  ChildParent,
  ChildPay,
  HaveChildDraft,
  PayPage,
  PickedLine,
  PlanDraftField,
} from "@flump/finance-engine/plans";
import {
  CollapsibleDrawer,
  DataList,
  DELTA_PANEL_COPY,
  Heading,
  PercentInput,
  ProjectionNotice,
  Select,
  Switch,
  VisuallyHidden,
  WholeNumberInput,
} from "@repo/ui";
import type { FC } from "react";
import { lineKey } from "../../planDrafts";
import { PlanField, PlanMoneyField, PlanMonthField } from "../PlanField/PlanField";
import {
  childFigure,
  childLink,
  childNote,
  childPart,
  childWorking,
} from "../PlanHaveChild/PlanHaveChild.styles";

export interface PlanChildPayProps {
  parent: ChildParent;
  draft: HaveChildDraft;
  offered: ReadonlyArray<PickedLine>;
  pay: PayPage;
  thisMonth: string;
  wrong: ReadonlyArray<PlanDraftField>;
  hasNotice: boolean;
  onDraft: (draft: HaveChildDraft) => void;
}

const RUNS = [1, 2] as const;

export const PlanChildPay: FC<PlanChildPayProps> = ({
  parent,
  draft,
  offered,
  pay: page,
  thisMonth,
  wrong,
  hasNotice,
  onDraft,
}) => {
  const pay = draft[parent];
  const { leave, plan } = pay;
  const change = (over: Partial<ChildPay>) => onDraft({ ...draft, [parent]: { ...pay, ...over } });
  const changeLeave = (over: Partial<ChildLeave>) => change({ leave: { ...leave, ...over } });
  const changeRun = (at: number, over: Partial<ChildLeave["employerPay"][number]>) =>
    changeLeave({
      employerPay: leave.employerPay.map((run, i) => (i === at ? { ...run, ...over } : run)),
    });
  const types = childLeaveTypes(page, parent);
  const kind = leave.type === null ? null : UK_LEAVE_TYPES[leave.type].pay.kind;
  const most = maxChildWeeksOff(draft, parent);
  const typed = isChildPayTyped(pay);

  return (
    <fieldset
      aria-labelledby={`plan-child-${parent}`}
      className={childPart()}
      data-testid={`plan-child-${parent}-pay`}
      id={`plan-child-${parent}-pay`}
    >
      <Heading as="h4" id={`plan-child-${parent}`} size="sm">
        {COPY[parent]}
      </Heading>
      {parent === "second" ? <p className={childNote()}>{COPY.noSecondLine}</p> : null}
      <PlanField field={`${parent}Line`} label={COPY.line[parent]} wrong={wrong}>
        {(control) => (
          <Select
            {...control}
            options={offered.map(({ ref, name }) => ({ value: lineKey(ref), label: name }))}
            placeholder={PLAN_FORM.chooseLine}
            value={pay.line ? lineKey(pay.line.ref) : ""}
            onChange={(event) =>
              onDraft(
                withChildPayLine(
                  draft,
                  parent,
                  offered.find(({ ref }) => lineKey(ref) === event.target.value) ?? null,
                ),
              )
            }
          />
        )}
      </PlanField>
      {pay.worksOut ? (
        <>
          {parent === "second" ? (
            <PlanMoneyField
              field="secondSalary"
              label={COPY.salary}
              value={pay.salary}
              wrong={wrong}
              onValue={(salary) => change({ salary })}
            />
          ) : null}
          <PlanField field={`${parent}Type`} label={COPY.type} wrong={wrong}>
            {(control) => (
              <Select
                {...control}
                options={types.map((id) => ({ value: id, label: LEAVE_TYPE_NAME[id] }))}
                placeholder={COPY.chooseType}
                value={leave.type ?? ""}
                onChange={(event) => {
                  const type = types.find((id) => id === event.target.value);
                  if (type) {
                    change({ leave: withChildLeaveType(type) });
                  }
                }}
              />
            )}
          </PlanField>
        </>
      ) : null}
      <PlanMonthField
        field={`${parent}From`}
        label={pay.worksOut ? PARENTAL_LEAVE.startMonth : PLAN_FORM.from}
        thisMonth={thisMonth}
        value={pay.from}
        wrong={wrong}
        onValue={(from) => change({ from })}
        {...(pay.worksOut ? { hint: PARENTAL_LEAVE.startHint } : {})}
      />
      {pay.worksOut && leave.type !== null ? (
        <>
          <PlanField
            field={`${parent}Weeks`}
            hint={COPY.weeksHint(most)}
            label={COPY.weeksOff}
            wrong={wrong}
          >
            {(control) => (
              <WholeNumberInput
                {...control}
                max={UK_LEAVE_TYPES[leave.type ?? "maternity"].maxWeeksOff}
                min={1}
                value={leave.weeksOff}
                onValueChange={(weeksOff) => changeLeave({ weeksOff })}
              />
            )}
          </PlanField>
          {kind === "allowance" ? (
            <PlanMoneyField
              field={`${parent}Allowance`}
              hint={PARENTAL_LEAVE.allowanceHint}
              label={PARENTAL_LEAVE.allowance}
              value={leave.allowanceWeekly}
              wrong={wrong}
              onValue={(allowanceWeekly) => changeLeave({ allowanceWeekly })}
            />
          ) : (
            <Switch
              checked={leave.employerPaysMore}
              label={COPY.employer[parent]}
              onChange={(event) => changeLeave({ employerPaysMore: event.target.checked })}
            />
          )}
          {kind === "statutory" && leave.employerPaysMore ? (
            <>
              {RUNS.map((run) => (
                <div className={childPart()} key={run}>
                  <PlanField
                    field={`${parent}Weeks${run}`}
                    label={PARENTAL_LEAVE.runWeeks(run)}
                    optional={run === 2}
                    wrong={wrong}
                  >
                    {(control) => (
                      <WholeNumberInput
                        {...control}
                        max={most}
                        value={leave.employerPay[run - 1]?.weeks ?? null}
                        onValueChange={(weeks) => changeRun(run - 1, { weeks })}
                      />
                    )}
                  </PlanField>
                  <PlanField
                    field={`${parent}Percent${run}`}
                    label={PARENTAL_LEAVE.runPercent(run)}
                    optional={run === 2}
                    wrong={wrong}
                  >
                    {(control) => (
                      <PercentInput
                        {...control}
                        max={100}
                        min={0}
                        value={leave.employerPay[run - 1]?.percent ?? null}
                        onValueChange={(percent) => changeRun(run - 1, { percent })}
                      />
                    )}
                  </PlanField>
                </div>
              ))}
              <Switch
                checked={leave.statutoryOnTop}
                hint={PARENTAL_LEAVE.onTopHint}
                label={PARENTAL_LEAVE.onTop}
                onChange={(event) => changeLeave({ statutoryOnTop: event.target.checked })}
              />
            </>
          ) : null}
        </>
      ) : null}
      {typed ? (
        <>
          {pay.worksOut ? (
            <>
              <p className={childNote()}>{COPY.beforeTax}</p>
              {plan?.notes.map((note) => (
                <p className={childNote()} key={leaveNote(note)}>
                  {leaveNote(note)}
                </p>
              ))}
            </>
          ) : null}
          <PlanMoneyField
            field={`${parent}Amount`}
            hint={pay.joint ? PLAN_FORM.jointPayHint : PLAN_FORM.lowerPayHint}
            label={COPY.typedPay}
            value={pay.amount}
            wrong={wrong}
            onValue={(amount) => change({ amount })}
          />
          <PlanMonthField
            optional
            empty={PLAN_FORM.forGood}
            field={`${parent}To`}
            label={PLAN_FORM.until}
            thisMonth={thisMonth}
            value={pay.to}
            wrong={wrong}
            onValue={(to) => change({ to })}
          />
        </>
      ) : null}
      {pay.worksOut && leave.type !== null ? (
        <>
          {plan !== null && !typed ? (
            <LeaveResult
              assumptions={childPayAssumptions(page, draft, parent)}
              hasNotice={hasNotice}
              parent={parent}
              plan={plan}
            />
          ) : null}
          {!typed && joinsChildPayMonths(draft, parent) ? (
            <p className={childNote()}>{COPY.joined}</p>
          ) : null}
          {parent === "second" ? <p className={childNote()}>{COPY.secondAssumes}</p> : null}
          <p className={childNote()}>
            {[PARENTAL_LEAVE.qualify, COPY.onePerBirth, COPY.perParent].join(" ")}
          </p>
          <a
            className={childLink()}
            href={UK_LEAVE_TYPES[leave.type].eligibility}
            rel="noopener noreferrer"
            target="_blank"
          >
            {leaveGuideLabel(leave.type)}
            <VisuallyHidden> {COPY.newTab}</VisuallyHidden>
          </a>
          <CollapsibleDrawer title={PARENTAL_LEAVE.assumptions} variant="quiet">
            <ul className={childWorking()}>
              {LEAVE_ASSUMPTIONS.map((line) => (
                <li key={line}>{line}</li>
              ))}
            </ul>
          </CollapsibleDrawer>
        </>
      ) : null}
    </fieldset>
  );
};

const LeaveResult: FC<{
  plan: ParentalLeavePlan;
  parent: ChildParent;
  assumptions: ReadonlyArray<string>;
  hasNotice: boolean;
}> = ({ plan, assumptions, parent, hasNotice }) => (
  <div
    className={childPart()}
    data-testid={`plan-child-${parent}-months`}
    id={`plan-child-${parent}-months`}
  >
    <p className={childFigure()} id={`plan-child-${parent}-months-heading`}>
      {leaveMonthsHeading(plan)}
    </p>
    <DataList
      items={plan.months.map((month) => ({
        id: month.month,
        label: leaveMonthName(month.month),
        secondary: leaveMonthDetail(month),
        value: month.pay,
        valueProps: { fractionDigits: 0 },
      }))}
      labelledBy={`plan-child-${parent}-months-heading`}
      noun={{ one: "month", other: "months" }}
    />
    {[...assumptions, ...plan.notes.map(leaveNote)].map((words) => (
      <p className={childNote()} key={words}>
        {words}
      </p>
    ))}
    <ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} leadOnly={hasNotice} />
  </div>
);
