import { STAMP_DUTY } from "@flump/copy/mortgageEstimates";
import { PLAN_LINE_WORDS } from "@flump/copy/planAChange";
import { PLAN_MOVE_HOME as COPY } from "@flump/copy/planAChangeForms";
import {
  asksFirstTime,
  MAX_MORTGAGE_RATE,
  MAX_MORTGAGE_YEARS,
  moveHomeLoan,
  moveHomePayment,
  moveHomeTax,
  moveHomeUpFront,
  withHomeWay,
} from "@flump/finance-engine/plans";
import type { MoveHomeDraft, PickedLine, PlanDraftField } from "@flump/finance-engine/plans";
import { DELTA_PANEL_COPY, PercentInput, ProjectionNotice, WholeNumberInput } from "@repo/ui";
import type { FC } from "react";
import { PlanChoice } from "../PlanChoice/PlanChoice";
import { PlanField, PlanMoneyField } from "../PlanField/PlanField";
import { PlanLineChoices } from "../PlanLineChoices/PlanLineChoices";
import { moveFigure, moveNote, moveWorked } from "./PlanMoveHome.styles";

const WAYS = [
  { value: "rent", label: COPY.rentWay },
  { value: "buy", label: COPY.buyWay },
] as const;
const PLACES = [
  { value: "ENGLAND_NI", label: STAMP_DUTY.englandNi },
  { value: "SCOTLAND", label: STAMP_DUTY.scotland },
  { value: "WALES", label: STAMP_DUTY.wales },
] as const;
const YES_NO = [
  { value: "yes", label: STAMP_DUTY.yes },
  { value: "no", label: STAMP_DUTY.no },
] as const;
const PAY_BY = [
  { value: "payment", label: COPY.payByPayment },
  { value: "rate", label: COPY.payByRate },
] as const;

type MoneyKey =
  | "rent"
  | "deposit"
  | "price"
  | "tax"
  | "payment"
  | "costs"
  | "sale"
  | "councilTax"
  | "energy";

export interface PlanMoveHomeProps {
  draft: MoveHomeDraft;
  offered: ReadonlyArray<PickedLine>;
  wrong: ReadonlyArray<PlanDraftField>;
  hasNotice: boolean;
  onDraft: (draft: MoveHomeDraft) => void;
}

export const PlanMoveHome: FC<PlanMoveHomeProps> = ({
  draft,
  offered,
  wrong,
  hasNotice,
  onDraft,
}) => {
  const change = (over: Partial<MoveHomeDraft>) => onDraft({ ...draft, ...over });
  const money = (
    field: MoneyKey,
    label: string,
    more: { hint?: string; optional?: boolean } = {},
  ) => (
    <PlanMoneyField
      field={field}
      label={label}
      value={draft[field]}
      wrong={wrong}
      onValue={(value) => change({ [field]: value })}
      {...more}
    />
  );
  const optional = { optional: true };
  const tax = moveHomeTax(draft);
  const loan = moveHomeLoan(draft);
  const payment = moveHomePayment(draft);
  const upFront = moveHomeUpFront(draft);

  return (
    <>
      <PlanChoice
        field="homeWay"
        legend={COPY.way}
        options={WAYS}
        value={draft.way}
        wrong={wrong}
        onPick={(way) => onDraft(withHomeWay(draft, way))}
      />
      {offered.length > 0 ? (
        <PlanLineChoices
          legend={COPY.lines}
          offered={offered}
          picked={draft.lines}
          onPick={(lines) => change({ lines })}
        />
      ) : null}
      {draft.way === "rent" ? (
        <>
          {money("rent", COPY.rent)}
          {money("deposit", COPY.deposit)}
        </>
      ) : null}
      {draft.way === "buy" ? (
        <>
          {money("price", COPY.price)}
          {money("deposit", COPY.deposit)}
          {draft.ukTax ? (
            <PlanChoice
              field="place"
              legend={STAMP_DUTY.place}
              options={PLACES}
              value={draft.place}
              wrong={wrong}
              onPick={(place) => change({ place, firstTime: null })}
            />
          ) : (
            money("tax", COPY.tax, optional)
          )}
          {asksFirstTime(draft) ? (
            <PlanChoice
              field="firstTime"
              hint={STAMP_DUTY.firstTimeBuyerHint}
              legend={STAMP_DUTY.firstTimeBuyer}
              options={YES_NO}
              value={draft.firstTime === null ? null : draft.firstTime ? "yes" : "no"}
              wrong={wrong}
              onPick={(answer) => change({ firstTime: answer === "yes" })}
            />
          ) : null}
          {tax ? (
            <div className={moveWorked()} data-testid="plan-move-tax" id="plan-move-tax">
              <p className={moveFigure()}>
                {COPY.taxLine(PLAN_LINE_WORDS.propertyTax(draft.place), tax.taxGbp)}
              </p>
              <p className={moveNote()}>{STAMP_DUTY.notIncluded}</p>
              <ProjectionNotice lead={DELTA_PANEL_COPY.unverifiedBanner} leadOnly={hasNotice} />
            </div>
          ) : null}
          {loan === 0 ? (
            <p className={moveNote()}>{COPY.noLoan}</p>
          ) : (
            <PlanChoice
              field="payBy"
              legend={COPY.payBy}
              options={PAY_BY}
              value={draft.payBy}
              wrong={wrong}
              onPick={(payBy) => change({ payBy, payment: null, rate: null, years: null })}
            />
          )}
          {loan !== 0 && draft.payBy === "payment" ? money("payment", COPY.payment) : null}
          {loan !== 0 && draft.payBy === "rate" ? (
            <>
              <PlanField field="rate" label={COPY.rate} wrong={wrong}>
                {(control) => (
                  <PercentInput
                    {...control}
                    max={MAX_MORTGAGE_RATE}
                    value={draft.rate}
                    onValueChange={(rate) => change({ rate })}
                  />
                )}
              </PlanField>
              <PlanField field="years" label={COPY.years} wrong={wrong}>
                {(control) => (
                  <WholeNumberInput
                    {...control}
                    max={MAX_MORTGAGE_YEARS}
                    min={1}
                    value={draft.years}
                    onValueChange={(years) => change({ years })}
                  />
                )}
              </PlanField>
              {loan !== null && payment !== null ? (
                <div
                  className={moveWorked()}
                  data-testid="plan-move-payment"
                  id="plan-move-payment"
                >
                  <p className={moveFigure()}>{COPY.worked(loan, payment)}</p>
                  <p className={moveNote()}>{COPY.workedNotice}</p>
                </div>
              ) : null}
            </>
          ) : null}
        </>
      ) : null}
      {draft.way === null ? null : (
        <>
          {money("costs", COPY.costs, { ...optional, hint: COPY.costsHint })}
          {money("sale", COPY.sale, optional)}
          {draft.ukTax ? money("councilTax", COPY.councilTax, optional) : null}
          {money("energy", COPY.energy, optional)}
        </>
      )}
      {upFront === null ? null : (
        <div className={moveWorked()} data-testid="plan-move-up-front" id="plan-move-up-front">
          <p className={moveFigure()}>{COPY.upFront(upFront)}</p>
          <p className={moveNote()}>{COPY.upFrontHint}</p>
        </div>
      )}
    </>
  );
};
