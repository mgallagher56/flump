import { PLAN_FORM } from "@flump/copy/planAChange";
import { PLAN_NEW_PAY as COPY } from "@flump/copy/planAChangeForms";
import { MAX_WEEKLY_HOURS, newPayEstimate, withNewPay } from "@flump/finance-engine/plans";
import type { NewPayDraft, PayPage, PlanDraftField } from "@flump/finance-engine/plans";
import {
  DecimalInput,
  DELTA_PANEL_COPY,
  Money,
  ProjectionNotice,
  Table,
  TBody,
  Td,
  Th,
  THead,
  Tr,
} from "@repo/ui";
import type { FC } from "react";
import { Link } from "react-router";
import { useRolloutFeatures } from "~/hooks/useRolloutFeatures";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanField, PlanMoneyField } from "../PlanField/PlanField";
import { payLink, payNote, payResult, payTable } from "./PlanNewPay.styles";

const WAYS = [
  { value: "hours", label: COPY.hours },
  { value: "salary", label: COPY.salary },
] as const;

const PARTS = [
  ["incomeTax", COPY.incomeTax],
  ["nationalInsurance", COPY.nationalInsurance],
  ["pension", COPY.pension],
  ["studentLoan", COPY.studentLoan],
  ["takeHome", COPY.takeHome],
] as const;

export interface PlanNewPayProps {
  draft: NewPayDraft;
  pay: PayPage;
  wrong: ReadonlyArray<PlanDraftField>;
  hasNotice: boolean;
  onDraft: (draft: NewPayDraft) => void;
}

export const PlanNewPay: FC<PlanNewPayProps> = ({ draft, pay, wrong, hasNotice, onDraft }) => {
  const showsRetirement = useRolloutFeatures()?.includes("retirementLowerPay") === true;
  const change = (over: Partial<NewPayDraft>) => onDraft(withNewPay(pay, { ...draft, ...over }));
  const estimate = newPayEstimate(pay, draft);

  const hours = (field: "hoursNow" | "hoursNew") => (
    <PlanField field={field} label={COPY[field]} wrong={wrong}>
      {(control) => (
        <DecimalInput
          {...control}
          max={MAX_WEEKLY_HOURS}
          min={0}
          value={draft[field]}
          onValueChange={(value) => change({ [field]: value })}
        />
      )}
    </PlanField>
  );

  return (
    <>
      {draft.worksOut ? (
        <>
          <PlanChoice
            field="newPayBy"
            legend={COPY.by}
            options={WAYS}
            value={draft.by}
            wrong={wrong}
            onPick={(by) => change({ by, hoursNow: null, hoursNew: null, salary: null })}
          />
          {draft.by === "hours" ? (
            <>
              {hours("hoursNow")}
              {hours("hoursNew")}
            </>
          ) : null}
          {draft.by === "salary" ? (
            <PlanMoneyField
              field="salary"
              label={COPY.salaryAmount}
              value={draft.salary}
              wrong={wrong}
              onValue={(salary) => change({ salary })}
            />
          ) : null}
        </>
      ) : (
        <PlanMoneyField
          field="amount"
          hint={draft.joint ? PLAN_FORM.jointPayHint : PLAN_FORM.lowerPayHint}
          label={PLAN_FORM.lowerPayAmount}
          value={draft.amount}
          wrong={wrong}
          onValue={(amount) => onDraft({ ...draft, amount })}
        />
      )}
      {estimate ? (
        <div className={payResult()} data-testid="plan-new-pay-result" id="plan-new-pay-result">
          <Table appearance="soft" caption={COPY.working} className={payTable()}>
            <THead>
              <Tr>
                <Th>{COPY.aMonth}</Th>
                <Th numeric>{COPY.now}</Th>
                <Th numeric>{COPY.next}</Th>
              </Tr>
            </THead>
            <TBody>
              <Tr>
                <Th scope="row">{COPY.payBeforeTax}</Th>
                <Td numeric>
                  <Money value={estimate.now.workings.payBeforeTax.total ?? null} />
                </Td>
                <Td numeric>
                  <Money value={estimate.next.workings.payBeforeTax.total ?? null} />
                </Td>
              </Tr>
              {PARTS.map(([part, label]) => (
                <Tr key={part}>
                  <Th scope="row">{label}</Th>
                  <Td numeric>
                    <Money value={estimate.now.monthlyParts[part]} />
                  </Td>
                  <Td numeric>
                    <Money value={estimate.next.monthlyParts[part]} />
                  </Td>
                </Tr>
              ))}
            </TBody>
          </Table>
          <p className={payNote()}>{[COPY.assumes, ...estimate.notes].join(" ")}</p>
          <ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} leadOnly={hasNotice} />
        </div>
      ) : null}
      {showsRetirement ? (
        <p className={payNote()}>
          {COPY.retirement.before}
          <Link className={payLink()} to="/app/retirement">
            {COPY.retirement.link}
          </Link>
          {COPY.retirement.after}
        </p>
      ) : null}
    </>
  );
};
