import { CHILD_BENEFIT, planBenefitWorking } from "@flump/copy/childBenefit";
import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM, PLAN_HAVE_CHILD as COPY } from "@flump/copy/planAChangeForms";
import { childBenefitRules, MAX_CHILD_BENEFIT_CHILDREN } from "@flump/finance-engine/pay";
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
  PlanDraftField,
} from "@flump/finance-engine/plans";
import {
  CollapsibleDrawer,
  DELTA_PANEL_COPY,
  InlineAlert,
  ProjectionNotice,
  VisuallyHidden,
  WholeNumberInput,
} from "@repo/ui";
import type { FC } from "react";
import { PlanChildPay } from "../PlanChildPay/PlanChildPay";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanField, PlanMoneyField, PlanMonthField } from "../PlanField/PlanField";
import { childFigure, childLink, childNote, childPart, childWorking } from "./PlanHaveChild.styles";

const CHILDCARE_CALCULATOR = "/tools/childcare-cost-calculator";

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
  wrong: ReadonlyArray<PlanDraftField>;
  hasNotice: boolean;
  onDraft: (draft: HaveChildDraft) => void;
}

export const PlanHaveChild: FC<PlanHaveChildProps> = ({
  draft,
  offered,
  pay,
  thisMonth,
  wrong,
  hasNotice,
  onDraft,
}) => {
  const change = (over: Partial<HaveChildDraft>) => onDraft({ ...draft, ...over });
  const month = { thisMonth, wrong };
  const runs = childBenefitRuns(draft, lastPlanMonth(thisMonth));
  const parents = CHILD_PARENTS.filter((parent) => childPayChanges(draft, parent));
  const noticeAbove = hasNotice || parents.some((parent) => showsChildLeavePay(draft, parent));
  const shared = { draft, offered, pay, thisMonth, wrong, onDraft };

  const children = (field: "children" | "counted", hint?: string) => (
    <PlanField field={field} label={COPY[field]} wrong={wrong} {...(hint ? { hint } : {})}>
      {(control) => (
        <WholeNumberInput
          {...control}
          max={MAX_CHILD_BENEFIT_CHILDREN}
          min={field === "children" ? 1 : 0}
          value={draft[field]}
          onValueChange={(value) => change({ [field]: value })}
        />
      )}
    </PlanField>
  );

  return (
    <>
      <p className={childNote()}>{COPY.keeps}</p>
      {wrong.includes("childNothing") ? (
        <InlineAlert tone="danger">{PLAN_FORM_PROBLEM.childNothing}</InlineAlert>
      ) : null}
      <PlanChoice
        field="whose"
        legend={COPY.whose}
        options={WHOSE}
        value={draft.whose}
        wrong={wrong}
        onPick={(whose) => change({ whose })}
      />
      {parents.length > 0 && offered.length === 0 ? (
        <InlineAlert tone="info">{PLAN_FORM.noIncomeLines}</InlineAlert>
      ) : null}
      {parents.map((parent) => (
        <PlanChildPay
          key={parent}
          parent={parent}
          {...shared}
          hasNotice={hasNotice || (parent === "second" && showsChildLeavePay(draft, "mine"))}
        />
      ))}
      {draft.ukRules ? (
        <PlanChoice
          field="benefit"
          legend={COPY.benefit}
          options={YES_NO}
          value={draft.benefit}
          wrong={wrong}
          onPick={(benefit) =>
            change({ benefit, children: null, counted: null, benefitFrom: null })
          }
        />
      ) : (
        <PlanMoneyField
          optional
          field="support"
          hint={COPY.supportHint}
          label={COPY.support}
          value={draft.support}
          wrong={wrong}
          onValue={(support) => change({ support })}
        />
      )}
      {draft.benefit === "yes" ? (
        <>
          {children("children")}
          {children("counted", COPY.countedHint)}
        </>
      ) : null}
      {draft.benefit === "yes" || (draft.support ?? 0) > 0 ? (
        <PlanMonthField
          field="benefitFrom"
          label={draft.ukRules ? COPY.benefitFrom : COPY.supportFrom}
          value={draft.benefitFrom}
          onValue={(benefitFrom) => change({ benefitFrom })}
          {...month}
        />
      ) : null}
      {runs.length > 0 ? <BenefitResult hasNotice={noticeAbove} runs={runs} /> : null}
      <PlanMoneyField
        optional
        field="childcare"
        hint={COPY.childcareHint}
        label={COPY.childcare}
        value={draft.childcare}
        wrong={wrong}
        onValue={(childcare) => change({ childcare })}
      />
      {draft.ukRules ? (
        <a
          className={childLink()}
          href={CHILDCARE_CALCULATOR}
          rel="noopener noreferrer"
          target="_blank"
        >
          {COPY.childcareLink}
          <VisuallyHidden> {COPY.newTab}</VisuallyHidden>
        </a>
      ) : null}
      {(draft.childcare ?? 0) > 0 ? (
        <>
          <PlanMonthField
            field="childcareFrom"
            label={COPY.childcareFrom}
            value={draft.childcareFrom}
            onValue={(childcareFrom) => change({ childcareFrom })}
            {...month}
          />
          <PlanMonthField
            optional
            empty={PLAN_FORM.forGood}
            field="childcareTo"
            label={COPY.childcareTo}
            value={draft.childcareTo}
            onValue={(childcareTo) => change({ childcareTo })}
            {...month}
          />
        </>
      ) : null}
      <PlanMoneyField
        optional
        field="childCosts"
        hint={COPY.costsHint}
        label={COPY.costs}
        value={draft.costs}
        wrong={wrong}
        onValue={(costs) => change({ costs })}
      />
      {(draft.costs ?? 0) > 0 ? (
        <PlanMonthField
          field="costsMonth"
          label={COPY.costsMonth}
          value={draft.costsMonth}
          onValue={(costsMonth) => change({ costsMonth })}
          {...month}
        />
      ) : null}
    </>
  );
};

const BenefitResult: FC<{ runs: ReadonlyArray<ChildBenefitRun>; hasNotice: boolean }> = ({
  runs,
  hasNotice,
}) => {
  const announced = runs.find((run) => run.announced);
  const later = runs.find((run) => run.latestUsed);
  return (
    <div className={childPart()} data-testid="plan-child-benefit" id="plan-child-benefit">
      <div>
        {runs.map(({ from, amount }) => (
          <p className={childFigure()} key={from}>
            {COPY.benefitLine(amount, from)}
          </p>
        ))}
      </div>
      <p className={childNote()}>{COPY.beforeCharge}</p>
      <p className={childNote()}>
        {[
          CHILD_BENEFIT.notChecked,
          COPY.monthlyShare,
          ...(announced ? [COPY.announced(announced.taxYear)] : []),
          ...(later ? [COPY.latestRates(later.taxYear)] : []),
        ].join(" ")}
      </p>
      <CollapsibleDrawer title={CHILD_BENEFIT.working} variant="quiet">
        <ul className={childWorking()}>
          {planBenefitWorking(runs, childBenefitRules).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </CollapsibleDrawer>
      <ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} leadOnly={hasNotice} />
    </div>
  );
};
