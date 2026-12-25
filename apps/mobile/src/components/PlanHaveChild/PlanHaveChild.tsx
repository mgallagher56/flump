import { DATES } from "@flump/copy/budget";
import { CHILD_BENEFIT, planBenefitWorking } from "@flump/copy/childBenefit";
import { ZONE } from "@flump/copy/pay";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM, PLAN_HAVE_CHILD as COPY } from "@flump/copy/planAChangeForms";
import { childBenefitRules } from "@flump/finance-engine/pay";
import {
  CHILD_PARENTS,
  childBenefitRuns,
  childPayChanges,
  lastPlanMonth,
  showsChildLeavePay,
} from "@flump/finance-engine/plans";
import type {
  ChildBenefitRun,
  HaveChildDraft,
  PayPage,
  PickedLine,
} from "@flump/finance-engine/plans";
import { useMemo } from "react";
import { View } from "react-native";
import { useFigureWords } from "../../features/budget/plans/figureWords";
import { useTheme } from "../../theme/ThemeProvider/ThemeProvider";
import { BudgetMonthField } from "../BudgetMonthField/BudgetMonthField";
import { Button } from "../Button/Button";
import { CollapsibleDrawer } from "../CollapsibleDrawer/CollapsibleDrawer";
import { FormField } from "../FormField/FormField";
import { InlineAlert } from "../InlineAlert/InlineAlert";
import { PlanChildPay } from "../PlanChildPay/PlanChildPay";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanMoneyField } from "../PlanMoneyField/PlanMoneyField";
import type { PlanFieldForm } from "../PlanMoneyField/PlanMoneyField";
import { ProjectionNotice } from "../ProjectionNotice/ProjectionNotice";
import { Text } from "../Text/Text";
import { WholeNumberInput } from "../WholeNumberInput/WholeNumberInput";
import { createStyles } from "./PlanHaveChild.styles";

const WHOSE = [
  { value: "mine", label: COPY.whoseMine },
  { value: "second", label: COPY.whoseSecond },
  { value: "both", label: COPY.whoseBoth },
  { value: "neither", label: COPY.whoseNeither },
] as const;
const YES_NO = [
  { value: "yes", label: COPY.yes },
  { value: "no", label: COPY.no },
] as const;

export interface PlanHaveChildProps {
  draft: HaveChildDraft;
  offered: ReadonlyArray<PickedLine>;
  pay: PayPage;
  thisMonth: string;
  form: PlanFieldForm;
  hasNotice: boolean;
  onDraft: (draft: HaveChildDraft) => void;
  onOpenChildcare?: () => void;
}

export function PlanHaveChild({
  draft,
  offered,
  pay,
  thisMonth,
  form,
  hasNotice,
  onDraft,
  onOpenChildcare,
}: PlanHaveChildProps) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const { testID, errorOf } = form;
  const change = (over: Partial<HaveChildDraft>) => onDraft({ ...draft, ...over });
  const runs = childBenefitRuns(draft, lastPlanMonth(thisMonth));
  const parents = CHILD_PARENTS.filter((parent) => childPayChanges(draft, parent));
  const noticeAbove = hasNotice || parents.some((parent) => showsChildLeavePay(draft, parent));
  const month = (
    field: "benefitFrom" | "childcareFrom" | "childcareTo" | "costsMonth",
    label: string,
    emptyLabel: string = DATES.chooseMonth,
  ) => (
    <BudgetMonthField
      label={label}
      error={errorOf(field)}
      value={draft[field]}
      today={thisMonth}
      emptyLabel={emptyLabel}
      onChange={(value) => change({ [field]: value })}
      testID={`${testID}-${field}`}
    />
  );
  const children = (field: "children" | "counted", hint?: string) => (
    <FormField label={COPY[field]} hint={hint} error={errorOf(field)}>
      <WholeNumberInput
        value={draft[field]}
        accessibilityLabel={COPY[field]}
        onValueChange={(value) => change({ [field]: value })}
        testID={`${testID}-${field}`}
      />
    </FormField>
  );
  return (
    <>
      <Text textStyle="body.sm" color="secondary">
        {COPY.keeps}
      </Text>
      {errorOf("childNothing") ? (
        <InlineAlert
          haptic={false}
          message={PLAN_FORM_PROBLEM.childNothing}
          testID={`${testID}-childNothing`}
        />
      ) : null}
      <PlanChoice
        label={COPY.whose}
        options={WHOSE}
        value={draft.whose}
        error={errorOf("whose")}
        onChange={(whose) => change({ whose })}
        testID={`${testID}-whose`}
      />
      {parents.length > 0 && offered.length === 0 ? (
        <InlineAlert
          tone="info"
          haptic={false}
          message={PLAN_FORM.noIncomeLines}
          testID={`${testID}-no-income`}
        />
      ) : null}
      {parents.map((parent) => (
        <PlanChildPay
          key={parent}
          parent={parent}
          draft={draft}
          offered={offered}
          pay={pay}
          thisMonth={thisMonth}
          form={form}
          hasNotice={hasNotice || (parent === "second" && showsChildLeavePay(draft, "mine"))}
          onDraft={onDraft}
        />
      ))}
      {draft.ukRules ? (
        <PlanChoice
          label={COPY.benefit}
          options={YES_NO}
          value={draft.benefit}
          error={errorOf("benefit")}
          onChange={(benefit) =>
            change({ benefit, children: null, counted: null, benefitFrom: null })
          }
          testID={`${testID}-benefit`}
        />
      ) : (
        <PlanMoneyField
          label={COPY.support}
          hint={COPY.supportHint}
          optional
          field="support"
          value={draft.support}
          form={form}
          onChange={(support) => change({ support })}
        />
      )}
      {draft.benefit === "yes" ? (
        <>
          {children("children")}
          {children("counted", COPY.countedHint)}
        </>
      ) : null}
      {draft.benefit === "yes" || (draft.support ?? 0) > 0
        ? month("benefitFrom", draft.ukRules ? COPY.benefitFrom : COPY.supportFrom)
        : null}
      {runs.length > 0 ? (
        <BenefitResult runs={runs} hasNotice={noticeAbove} testID={`${testID}-child-benefit`} />
      ) : null}
      <PlanMoneyField
        label={COPY.childcare}
        hint={COPY.childcareHint}
        optional
        field="childcare"
        value={draft.childcare}
        form={form}
        onChange={(childcare) => change({ childcare })}
      />
      {draft.ukRules && onOpenChildcare ? (
        <Button
          label={COPY.childcareLink}
          variant="link"
          size="sm"
          accessibilityRole="link"
          style={styles.link}
          testID={`${testID}-childcare-link`}
          onPress={onOpenChildcare}
        />
      ) : null}
      {(draft.childcare ?? 0) > 0 ? (
        <>
          {month("childcareFrom", COPY.childcareFrom)}
          {month("childcareTo", COPY.childcareTo, PLAN_FORM.forGood)}
        </>
      ) : null}
      <PlanMoneyField
        label={COPY.costs}
        hint={COPY.costsHint}
        optional
        field="childCosts"
        value={draft.costs}
        form={form}
        onChange={(costs) => change({ costs })}
      />
      {(draft.costs ?? 0) > 0 ? month("costsMonth", COPY.costsMonth) : null}
    </>
  );
}

function BenefitResult({
  runs,
  hasNotice,
  testID,
}: {
  runs: ReadonlyArray<ChildBenefitRun>;
  hasNotice: boolean;
  testID: string;
}) {
  const theme = useTheme();
  const styles = useMemo(() => createStyles(theme), [theme]);
  const words = useFigureWords();
  const announced = runs.find((run) => run.announced);
  const later = runs.find((run) => run.latestUsed);
  return (
    <View style={styles.result} testID={testID}>
      <View style={styles.figures}>
        {runs.map(({ from, amount }) => {
          const line = COPY.benefitLine(amount, from);
          return (
            <Text key={from} textStyle="label.md" tabular accessibilityLabel={words.spoken(line)}>
              {words.shown(line)}
            </Text>
          );
        })}
      </View>
      <Text textStyle="body.sm" color="secondary">
        {COPY.beforeCharge}
      </Text>
      <Text textStyle="body.sm" color="secondary">
        {[
          CHILD_BENEFIT.notChecked,
          COPY.monthlyShare,
          ...(announced ? [COPY.announced(announced.taxYear)] : []),
          ...(later ? [COPY.latestRates(later.taxYear)] : []),
        ].join(" ")}
      </Text>
      <CollapsibleDrawer
        label={CHILD_BENEFIT.working}
        openLabel={CHILD_BENEFIT.working}
        testID={`${testID}-working`}
      >
        {planBenefitWorking(runs, childBenefitRules).map((line) => (
          <Text key={line} textStyle="body.sm" color="secondary" tabular>
            {line}
          </Text>
        ))}
      </CollapsibleDrawer>
      <ProjectionNotice
        lead={ZONE.unverifiedBanner}
        leadOnly={hasNotice}
        testID={`${testID}-notice`}
      />
    </View>
  );
}
