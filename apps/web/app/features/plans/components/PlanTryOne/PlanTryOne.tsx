import { PLAN_FORM, PLAN_RESULT } from "@flump/copy/planAChange";
import { THINGS_TO_TRY as COPY } from "@flump/copy/thingsToTry";
import { asksTryAmount, isJointPlanLine, needsTryEnd } from "@flump/finance-engine/plans";
import type {
  PickedLine,
  PlanDraftField,
  TryDraft,
  YearPlanFacts,
} from "@flump/finance-engine/plans";
import { Select } from "@repo/ui";
import type { FC } from "react";
import { lineFrequency, lineKey } from "../../planDrafts";
import {
  PlanField,
  PlanFrequencyField,
  PlanMoneyField,
  PlanMonthField,
} from "../PlanField/PlanField";
import { tryResult } from "./PlanTryOne.styles";

const AMOUNT = {
  newAmount: PLAN_FORM.newAmount,
  setAside: COPY.setAside,
  extraMoney: COPY.extra,
  pause: "",
  moveOneOff: "",
} as const;

export interface PlanTryOneProps {
  draft: TryDraft;
  facts: YearPlanFacts;
  offered: ReadonlyArray<PickedLine>;
  words: ReadonlyArray<string>;
  wrong: ReadonlyArray<PlanDraftField>;
  onDraft: (draft: TryDraft) => void;
}

export const PlanTryOne: FC<PlanTryOneProps> = ({
  draft,
  facts,
  offered,
  words,
  wrong,
  onDraft,
}) => {
  const classes = tryResult();
  const { option, line } = draft;
  const change = (over: Partial<TryDraft>) => onDraft({ ...draft, ...over });
  const pick = (key: string) => {
    const picked = offered.find(({ ref }) => lineKey(ref) === key) ?? null;
    change({
      line: picked,
      frequency:
        picked && option === "newAmount" ? lineFrequency(facts, picked.ref) : draft.frequency,
    });
  };
  const moves = option === "moveOneOff";
  return (
    <>
      {option === "extraMoney" ? null : (
        <PlanField
          field="line"
          label={option === "setAside" ? COPY.savingsLine : COPY.cost}
          wrong={wrong}
        >
          {(control) => (
            <Select
              {...control}
              options={offered.map(({ ref, name }) => ({ value: lineKey(ref), label: name }))}
              placeholder={PLAN_FORM.chooseLine}
              value={line ? lineKey(line.ref) : ""}
              onChange={(event) => pick(event.target.value)}
            />
          )}
        </PlanField>
      )}
      {asksTryAmount(option) ? (
        <PlanMoneyField
          field="amount"
          hint={isJointPlanLine(facts.lines, line?.ref) ? PLAN_FORM.wholeAmount : undefined}
          label={AMOUNT[option]}
          value={draft.amount}
          wrong={wrong}
          onValue={(amount) => change({ amount })}
        />
      ) : null}
      {option === "newAmount" ? (
        <PlanFrequencyField
          value={draft.frequency}
          onChange={(frequency) => change({ frequency })}
        />
      ) : null}
      <PlanMonthField
        field="from"
        label={moves ? COPY.newMonth : PLAN_FORM.from}
        thisMonth={facts.thisMonth}
        value={draft.from}
        wrong={wrong}
        onValue={(from) => change({ from })}
      />
      {moves ? null : (
        <PlanMonthField
          empty={needsTryEnd(option) ? undefined : PLAN_FORM.forGood}
          field="to"
          label={PLAN_FORM.until}
          optional={!needsTryEnd(option)}
          thisMonth={facts.thisMonth}
          value={draft.to}
          wrong={wrong}
          onValue={(to) => change({ to })}
        />
      )}
      <div
        aria-live="polite"
        className={classes.root}
        data-testid="plan-try-result"
        id="plan-try-result"
      >
        {words.length > 0 ? <p className={classes.label}>{PLAN_RESULT.illustration}</p> : null}
        {words.map((text) => (
          <p key={text} className={classes.words}>
            {text}
          </p>
        ))}
      </div>
    </>
  );
};
