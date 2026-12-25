import { DATES } from "@flump/copy/budget";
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
import { ZONE } from "@flump/copy/pay";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_HAVE_CHILD as COPY } from "@flump/copy/planAChangeForms";
import { UK_LEAVE_TYPES } from "@flump/finance-engine/pay";
import type { ParentalLeavePlan, UkLeaveTypeId } from "@flump/finance-engine/pay";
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
} from "@flump/finance-engine/plans";
import { useMemo } from "react";
import { Linking, View } from "react-native";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { planLineKey } from "../../features/budget/plans/planDrafts";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { DataList } from "../DataList/DataList";
import { FormField } from "../FormField/FormField";
import { formatWholePounds } from "../Money/Money";
import { PercentInput } from "../PercentInput/PercentInput";
import { PlanMoneyField } from "../PlanMoneyField/PlanMoneyField";
import type { PlanFieldForm } from "../PlanMoneyField/PlanMoneyField";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { SelectField } from "../SelectField/SelectField";
import { Switch } from "../Switch/Switch";
import { Text } from "../Text/Text";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./PlanChildPay.styles";

export interface PlanChildPayProps {
  parent: ChildParent;
  draft: HaveChildDraft;
  offered: ReadonlyArray<PickedLine>;
  pay: PayPage;
  thisMonth: string;
  form: PlanFieldForm;
  hasNotice: boolean;
  onDraft: (draft: HaveChildDraft) => void;
}

const RUNS = [1, 2] as const;

export function PlanChildPay({
  parent,
  draft,
  offered,
  pay: page,
  thisMonth,
  form,
  hasNotice,
  onDraft,
}: PlanChildPayProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { testID, errorOf } = form;
  const pay = draft[parent];
  const { leave, plan } = pay;
  const change = (over: Partial<ChildPay>) => onDraft({ ...draft, [parent]: { ...pay, ...over } });
  const changeLeave = (over: Partial<ChildLeave>) => change({ leave: { ...leave, ...over } });
  const changeRun = (at: number, over: Partial<ChildLeave["employerPay"][number]>) =>
    changeLeave({
      employerPay: leave.employerPay.map((run, i) => (i === at ? { ...run, ...over } : run)),
    });
  const typed = isChildPayTyped(pay);
  const kind = leave.type === null ? null : UK_LEAVE_TYPES[leave.type].pay.kind;
  const notes = plan?.notes.map((note) => <Note key={leaveNote(note)} words={leaveNote(note)} />);
  const startLabel = pay.worksOut ? PARENTAL_LEAVE.startMonth : PLAN_FORM.from;

  return (
    <View style={styles.base} testID={`${testID}-${parent}`}>
      <Text accessibilityRole="header" textStyle="heading.sm">
        {COPY[parent]}
      </Text>
      {parent === "second" ? <Note words={COPY.noSecondLine} /> : null}
      <FormField label={COPY.line[parent]} error={errorOf(`${parent}Line`)}>
        <SelectField
          label={COPY.line[parent]}
          options={[
            { value: "", label: PLAN_FORM.chooseLine },
            ...offered.map(({ ref, name }) => ({ value: planLineKey(ref), label: name })),
          ]}
          value={pay.line ? planLineKey(pay.line.ref) : ""}
          onChange={(key) => {
            const line = offered.find(({ ref }) => planLineKey(ref) === key);
            onDraft(
              withChildPayLine(draft, parent, line ? { ref: line.ref, name: line.name } : null),
            );
          }}
          testID={`${testID}-${parent}Line`}
        />
      </FormField>
      {pay.worksOut && parent === "second" ? (
        <PlanMoneyField
          label={COPY.salary}
          field="secondSalary"
          value={pay.salary}
          form={form}
          onChange={(salary) => change({ salary })}
        />
      ) : null}
      {pay.worksOut ? (
        <FormField label={COPY.type} error={errorOf(`${parent}Type`)}>
          <SelectField<UkLeaveTypeId | "">
            label={COPY.type}
            options={[
              { value: "", label: COPY.chooseType },
              ...childLeaveTypes(page, parent).map((id) => ({
                value: id,
                label: LEAVE_TYPE_NAME[id],
              })),
            ]}
            value={leave.type ?? ""}
            onChange={(type) => {
              if (type !== "") {
                change({ leave: withChildLeaveType(type) });
              }
            }}
            testID={`${testID}-${parent}Type`}
          />
        </FormField>
      ) : null}
      <BudgetMonthField
        label={startLabel}
        hint={pay.worksOut ? PARENTAL_LEAVE.startHint : undefined}
        error={errorOf(`${parent}From`)}
        value={pay.from}
        today={thisMonth}
        emptyLabel={DATES.chooseMonth}
        onChange={(from) => change({ from })}
        testID={`${testID}-${parent}From`}
      />
      {pay.worksOut && leave.type !== null ? (
        <FormField
          label={COPY.weeksOff}
          hint={COPY.weeksHint(maxChildWeeksOff(draft, parent))}
          error={errorOf(`${parent}Weeks`)}
        >
          <WholeNumberInput
            value={leave.weeksOff}
            accessibilityLabel={COPY.weeksOff}
            onValueChange={(weeksOff) => changeLeave({ weeksOff })}
            testID={`${testID}-${parent}Weeks`}
          />
        </FormField>
      ) : null}
      {pay.worksOut && kind === "allowance" ? (
        <PlanMoneyField
          label={PARENTAL_LEAVE.allowance}
          hint={PARENTAL_LEAVE.allowanceHint}
          field={`${parent}Allowance`}
          value={leave.allowanceWeekly}
          form={form}
          onChange={(allowanceWeekly) => changeLeave({ allowanceWeekly })}
        />
      ) : null}
      {pay.worksOut && kind === "statutory" ? (
        <Switch
          label={COPY.employer[parent]}
          value={leave.employerPaysMore}
          onValueChange={(employerPaysMore) => changeLeave({ employerPaysMore })}
          testID={`${testID}-${parent}Employer`}
        />
      ) : null}
      {pay.worksOut && kind === "statutory" && leave.employerPaysMore ? (
        <>
          {RUNS.map((run) => {
            const name = (words: string) => (run === 2 ? PLAN_FORM.optional(words) : words);
            const weeks = name(PARENTAL_LEAVE.runWeeks(run));
            const percent = name(PARENTAL_LEAVE.runPercent(run));
            return (
              <View key={run} style={styles.base}>
                <FormField label={weeks} error={errorOf(`${parent}Weeks${run}`)}>
                  <WholeNumberInput
                    value={leave.employerPay[run - 1]?.weeks ?? null}
                    accessibilityLabel={weeks}
                    onValueChange={(next) => changeRun(run - 1, { weeks: next })}
                    testID={`${testID}-${parent}Weeks${run}`}
                  />
                </FormField>
                <FormField label={percent} error={errorOf(`${parent}Percent${run}`)}>
                  <PercentInput
                    value={leave.employerPay[run - 1]?.percent ?? null}
                    accessibilityLabel={percent}
                    onValueChange={(next) => changeRun(run - 1, { percent: next })}
                    testID={`${testID}-${parent}Percent${run}`}
                  />
                </FormField>
              </View>
            );
          })}
          <Switch
            label={PARENTAL_LEAVE.onTop}
            hint={PARENTAL_LEAVE.onTopHint}
            value={leave.statutoryOnTop}
            onValueChange={(statutoryOnTop) => changeLeave({ statutoryOnTop })}
            testID={`${testID}-${parent}OnTop`}
          />
        </>
      ) : null}
      {typed ? (
        <>
          {pay.worksOut ? <Note words={COPY.beforeTax} /> : null}
          {pay.worksOut ? notes : null}
          <PlanMoneyField
            label={COPY.typedPay}
            hint={pay.joint ? PLAN_FORM.jointPayHint : PLAN_FORM.lowerPayHint}
            field={`${parent}Amount`}
            value={pay.amount}
            form={form}
            onChange={(amount) => change({ amount })}
          />
          <BudgetMonthField
            label={PLAN_FORM.until}
            error={errorOf(`${parent}To`)}
            value={pay.to}
            today={thisMonth}
            emptyLabel={PLAN_FORM.forGood}
            onChange={(to) => change({ to })}
            testID={`${testID}-${parent}To`}
          />
        </>
      ) : null}
      {pay.worksOut && leave.type !== null ? (
        <>
          {plan !== null && !typed ? (
            <>
              <LeaveMonths plan={plan} testID={`${testID}-${parent}-months`} />
              {childPayAssumptions(page, draft, parent).map((words) => (
                <Note key={words} words={words} />
              ))}
              {notes}
              <ProjectionNotice
                lead={ZONE.unverifiedBanner}
                leadOnly={hasNotice}
                testID={`${testID}-${parent}-notice`}
              />
            </>
          ) : null}
          {!typed && joinsChildPayMonths(draft, parent) ? <Note words={COPY.joined} /> : null}
          {parent === "second" ? <Note words={COPY.secondAssumes} /> : null}
          <Note words={[PARENTAL_LEAVE.qualify, COPY.onePerBirth, COPY.perParent].join(" ")} />
          <Guide type={leave.type} testID={`${testID}-${parent}`} />
        </>
      ) : null}
    </View>
  );
}

function Note({ words }: { words: string }) {
  return (
    <Text textStyle="body.sm" color="secondary" tabular>
      {words}
    </Text>
  );
}

function LeaveMonths({ plan, testID }: { plan: ParentalLeavePlan; testID: string }) {
  const words = useFigureWords();
  return (
    <DataList
      caption={leaveMonthsHeading(plan)}
      captionHeading
      rows={plan.months.map((month) => {
        const figure = formatWholePounds(month.pay);
        return {
          id: month.month,
          label: leaveMonthName(month.month),
          figure: words.shown(figure),
          spoken: words.spoken(figure),
          note: words.shown(leaveMonthDetail(month)),
        };
      })}
      testID={testID}
    />
  );
}

function Guide({ type, testID }: { type: UkLeaveTypeId; testID: string }) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  return (
    <>
      <Button
        label={leaveGuideLabel(type)}
        variant="link"
        size="sm"
        accessibilityRole="link"
        style={styles.link}
        testID={`${testID}-guide`}
        onPress={() => void Linking.openURL(UK_LEAVE_TYPES[type].eligibility)}
      />
      <CollapsibleDrawer
        label={PARENTAL_LEAVE.assumptions}
        openLabel={PARENTAL_LEAVE.assumptions}
        testID={`${testID}-assumptions`}
      >
        {LEAVE_ASSUMPTIONS.map((line) => (
          <Note key={line} words={line} />
        ))}
      </CollapsibleDrawer>
    </>
  );
}
