import { budgetMonthLabel } from "@flump/copy/budget";
import { PLAN_RESULT } from "@flump/copy/planAChange";
import {
  PLAN_FORM_PROBLEM,
  PLAN_SELF_EMPLOYED as COPY,
  selfEmployedAssumptions,
  selfEmployedRates,
  selfEmployedPayments,
} from "@flump/copy/planAChangeForms";
import {
  asksLaterJobPay,
  lastPlanMonth,
  profitMonths,
  selfEmployedEstimate,
  selfEmployedNotes,
  selfEmployedRefusal,
  withWorkMonth,
} from "@flump/finance-engine/plans";
import type {
  PickedLine,
  PlanDraftField,
  SelfEmployedDraft,
  SelfEmployedEstimate,
} from "@flump/finance-engine/plans";
import {
  CollapsibleDrawer,
  DELTA_PANEL_COPY,
  Heading,
  InlineAlert,
  Money,
  ProjectionNotice,
  StatusBadge,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@repo/ui";
import type { FC } from "react";
import { planFieldId } from "../../planDrafts";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanMoneyField, PlanMonthField } from "../PlanField/PlanField";
import { PlanLineChoices } from "../PlanLineChoices/PlanLineChoices";
import {
  workFigure,
  workLegend,
  workList,
  workNote,
  workPart,
  workRow,
  workTable,
} from "./PlanSelfEmployed.styles";

const WAYS = [
  { value: "same", label: COPY.same },
  { value: "months", label: COPY.months },
] as const;

const ROWS = [
  ["profit", COPY.row.profit],
  ["jobPay", COPY.row.jobPay],
  ["incomeTax", COPY.row.incomeTax],
  ["nationalInsurance", COPY.row.nationalInsurance],
  ["takenFromPay", COPY.row.takenFromPay],
  ["tax", COPY.row.tax],
  ["setAside", COPY.row.setAside],
] as const;

type MoneyKey = "profit" | "profitAfter" | "jobFirst" | "taxTaken" | "jobLater";

export interface PlanSelfEmployedProps {
  draft: SelfEmployedDraft;
  offered: ReadonlyArray<PickedLine>;
  thisMonth: string;
  wrong: ReadonlyArray<PlanDraftField>;
  hasNotice: boolean;
  onDraft: (draft: SelfEmployedDraft) => void;
}

export const PlanSelfEmployed: FC<PlanSelfEmployedProps> = ({
  draft,
  offered,
  thisMonth,
  wrong,
  hasNotice,
  onDraft,
}) => {
  const { month, by, firstMonths } = draft;
  const last = lastPlanMonth(thisMonth);
  const refusal = selfEmployedRefusal(draft);
  if (draft.rates === null || refusal !== null) {
    return (
      <InlineAlert tone="info">
        {[...(refusal === null ? [] : [refusal]), PLAN_FORM_PROBLEM.taxRates].join(" ")}
      </InlineAlert>
    );
  }
  const change = (over: Partial<SelfEmployedDraft>) => onDraft({ ...draft, ...over });
  const money = (field: MoneyKey, label: string, hint: string, optional = false) => (
    <PlanMoneyField
      field={field}
      hint={hint}
      label={label}
      optional={optional}
      value={draft[field]}
      wrong={wrong}
      onValue={(value) => change({ [field]: value })}
    />
  );
  const estimate = selfEmployedEstimate(draft, thisMonth, last);

  return (
    <>
      <p className={workNote()}>{COPY.keeps}</p>
      <PlanMonthField
        field="from"
        label={COPY.month}
        thisMonth={thisMonth}
        value={month}
        wrong={wrong}
        onValue={(next) => onDraft(withWorkMonth(draft, next))}
      />
      {offered.length > 0 ? (
        <>
          <PlanLineChoices
            legend={COPY.lines}
            offered={offered}
            picked={draft.lines}
            onPick={(lines) => change({ lines })}
          />
          <p className={workNote()}>{COPY.linesHint}</p>
        </>
      ) : null}
      <PlanChoice
        field="profitBy"
        legend={COPY.by}
        options={WAYS}
        value={by}
        wrong={wrong}
        onPick={(way) => change({ by: way, profit: null, firstMonths: {}, profitAfter: null })}
      />
      {by === "same" ? money("profit", COPY.profit, COPY.profitHint) : null}
      {by === "months" && month !== null ? (
        <fieldset
          aria-describedby={wrong.includes("profitMonths") ? "plan-profit-months-error" : undefined}
          className={workPart()}
          id={planFieldId("profitMonths")}
          tabIndex={-1}
        >
          <legend className={workLegend()}>{COPY.profitMonths}</legend>
          <p className={workNote()}>{COPY.profitMonthsHint}</p>
          {wrong.includes("profitMonths") ? (
            <InlineAlert id="plan-profit-months-error" tone="danger">
              {PLAN_FORM_PROBLEM.profitMonths}
            </InlineAlert>
          ) : null}
          {profitMonths(month, last).map(({ field, month: when }) => (
            <PlanMoneyField
              optional
              field={field}
              key={field}
              label={budgetMonthLabel(when)}
              value={firstMonths[field] ?? null}
              wrong={wrong}
              onValue={(value) => change({ firstMonths: { ...firstMonths, [field]: value } })}
            />
          ))}
          {money("profitAfter", COPY.profitAfter, COPY.profitAfterHint)}
        </fieldset>
      ) : null}
      {money("jobFirst", COPY.jobFirst(month), COPY.jobFirstHint)}
      {money("taxTaken", COPY.taxTaken, COPY.taxTakenHint, true)}
      {asksLaterJobPay(draft, last) ? money("jobLater", COPY.jobLater, COPY.jobLaterHint) : null}
      {estimate ? <Tax draft={draft} estimate={estimate} hasNotice={hasNotice} /> : null}
    </>
  );
};

const Tax: FC<{
  draft: SelfEmployedDraft;
  estimate: SelfEmployedEstimate;
  hasNotice: boolean;
}> = ({ draft, estimate, hasNotice }) => {
  const { paid, notes } = selfEmployedPayments(estimate);
  const basis = selfEmployedNotes(draft);
  return (
    <div className={workPart()} data-testid="plan-self-employed-tax" id="plan-self-employed-tax">
      <div>
        <StatusBadge>{PLAN_RESULT.illustration}</StatusBadge>
      </div>
      <ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} leadOnly={hasNotice} />
      <Heading as="h4" size="xs">
        {COPY.working}
      </Heading>
      {estimate.years.map((year) => (
        <Table
          appearance="soft"
          caption={`${COPY.aYear} ${year.taxYear}`}
          className={workTable()}
          key={year.taxYear}
        >
          <THead>
            <Tr>
              <Th>{COPY.aYear}</Th>
              <Th numeric>{year.taxYear}</Th>
            </Tr>
          </THead>
          <TBody>
            {ROWS.map(([row, label]) => (
              <Tr key={row}>
                <Th className={workRow()} scope="row">
                  {label}
                </Th>
                <Td numeric>
                  <Money value={year[row]} />
                </Td>
              </Tr>
            ))}
          </TBody>
        </Table>
      ))}
      <p className={workNote()}>{COPY.setAsideNote}</p>
      <div>
        <p className={workFigure()}>{COPY.leaves}</p>
        {paid.map((line) => (
          <p className={workFigure()} key={line}>
            {line}
          </p>
        ))}
      </div>
      {[...notes, ...selfEmployedRates(basis), COPY.leftOut].map((line) => (
        <p className={workNote()} key={line}>
          {line}
        </p>
      ))}
      <CollapsibleDrawer title={COPY.assumptions} variant="quiet">
        <ul className={workList()}>
          {selfEmployedAssumptions(basis).map((line) => (
            <li key={line}>{line}</li>
          ))}
        </ul>
      </CollapsibleDrawer>
    </div>
  );
};
