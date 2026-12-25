import { DATES } from "@flump/copy/budget";
import { categoryLabel } from "@flump/copy/budgetShared";
import { PLAN_FORM as COPY } from "@flump/copy/planAChange";
import { PLAN_FORM_PROBLEM, PLAN_MOVE_HOME, planFullWords } from "@flump/copy/planAChangeForms";
import { planFormWords, THINGS_TO_TRY, tryResultWords } from "@flump/copy/thingsToTry";
import { MAX_BUDGET_NAME_LENGTH } from "@flump/finance-engine/budget-dates";
import {
  bigCostTotal,
  hasSelfEmployedRates,
  MAX_PLAN_PERCENT,
  planFormProblems,
  withPayLine,
  nextYearProblems,
  isJointPlanLine,
} from "@flump/finance-engine/plans";
import type {
  TryResult,
  NextYearTotals,
  PlanSides,
  PayPage,
  PickedLine,
  PlanChange,
  PlanDraftField,
  PlanStarterDraft,
  YearPlanFacts,
} from "@flump/finance-engine/plans";
import {
  Button,
  Checkbox,
  controlProps,
  CurrencyInput,
  FormActions,
  FormField,
  Heading,
  InlineAlert,
  PercentInput,
  RadioCardGroup,
  SegmentedControl,
  Select,
  TextInput,
  WholeNumberInput,
} from "@repo/ui";
import { useEffect, useState } from "react";
import type { FC, FormEvent, ReactNode } from "react";
import { BUDGET_FREQUENCY_OPTIONS } from "~/features/budget/budgetLabels";
import { defaultEssential } from "~/features/budget/defaultEssential";
import { oneOf } from "~/utils/optionValue";
import {
  isOneOffLine,
  lineFrequency,
  lineKey,
  linesForStarter,
  linesForTry,
  planFieldId,
  planFocusId,
  nextYearFieldId,
  planMonthOptions,
} from "../../planDrafts";
import { PlanFrequencyField } from "../PlanField/PlanField";
import { PlanHaveChild } from "../PlanHaveChild/PlanHaveChild";
import { PlanLineChoices } from "../PlanLineChoices/PlanLineChoices";
import { PlanMoveHome } from "../PlanMoveHome/PlanMoveHome";
import { PlanNewPay } from "../PlanNewPay/PlanNewPay";
import { PlanNextYear } from "../PlanNextYear/PlanNextYear";
import { PlanSelfEmployed } from "../PlanSelfEmployed/PlanSelfEmployed";
import { PlanTryOne } from "../PlanTryOne/PlanTryOne";
import { changeForm, totalHint, totalLine } from "./PlanChangeForm.styles";

const MAX_PAYMENTS = 999;
const FREQUENCIES = [...BUDGET_FREQUENCY_OPTIONS.map(({ value }) => value), "once" as const];

export interface PlanChangeFormProps {
  draft: PlanStarterDraft;
  editing: PlanChange | null;
  facts: YearPlanFacts;
  accounts: Parameters<typeof linesForTry>[1];
  categories: ReadonlyArray<string>;
  pay: PayPage;
  hasRoom: boolean;
  hasNotice: boolean;
  tried: TryResult | null;
  nextYear: PlanSides<NextYearTotals> | null;
  onDraft: (draft: PlanStarterDraft) => void;
  onSubmit: () => void;
  onCancel: () => void;
}

export const PlanChangeForm: FC<PlanChangeFormProps> = ({
  draft,
  editing,
  facts,
  accounts,
  categories,
  pay,
  hasRoom,
  hasNotice,
  tried,
  nextYear,
  onDraft,
  onSubmit,
  onCancel,
}) => {
  useEffect(() => document.getElementById("plan-change-heading")?.focus(), []);
  const [sent, setSent] = useState(false);
  const problems = planFormProblems(draft, { thisMonth: facts.thisMonth, editing });
  const wrong = sent ? problems : [];
  const errorOf = (field: PlanDraftField) =>
    wrong.includes(field) ? PLAN_FORM_PROBLEM[field] : undefined;

  const needsIncome =
    (draft.starter === "lowerPay" ||
      draft.starter === "newPay" ||
      draft.starter === "incomeStopped") &&
    linesForStarter(facts, draft.starter).length === 0;

  const tryLines = draft.starter === "tryOne" ? linesForTry(facts, accounts, draft.option) : null;
  const nothingToTry =
    draft.starter === "tryOne" && draft.option !== "extraMoney" && tryLines?.length === 0;

  const noRates = draft.starter === "selfEmployed" && !hasSelfEmployedRates(draft);

  const submit = (event: FormEvent) => {
    event.preventDefault();
    setSent(true);
    const [first] = problems;
    const [answer] = draft.starter === "nextYear" ? nextYearProblems(draft) : [];
    if (first) {
      (
        document.getElementById(
          answer && draft.starter === "nextYear"
            ? nextYearFieldId(draft, answer)
            : planFocusId(first),
        ) ?? document.getElementById("plan-change-heading")
      )?.focus();
    } else if (hasRoom) {
      onSubmit();
    }
  };

  const text = (value: string, label: string, onChange: (value: string) => void) => (
    <FormField required error={errorOf("name")} id={planFieldId("name")} label={label}>
      {(field) => (
        <TextInput
          {...controlProps(field)}
          maxLength={MAX_BUDGET_NAME_LENGTH}
          value={value}
          onChange={(event) => onChange(event.target.value)}
        />
      )}
    </FormField>
  );

  const money = (
    problem: "amount" | "monthly" | "value",
    value: number | null,
    label: string,
    onChange: (value: number | null) => void,
    more: { hint?: string; optional?: boolean } = {},
  ) => (
    <FormField
      error={errorOf(problem)}
      id={planFieldId(problem)}
      label={label}
      required={!more.optional}
      {...more}
    >
      {(field) => <CurrencyInput {...controlProps(field)} value={value} onValueChange={onChange} />}
    </FormField>
  );

  const month = (
    problem: "from" | "to",
    value: string | null,
    label: string,
    empty: string,
    onChange: (value: string | null) => void,
  ) => (
    <FormField
      error={errorOf(problem)}
      id={planFieldId(problem)}
      label={label}
      required={problem === "from"}
    >
      {(field) => (
        <Select
          {...controlProps(field)}
          options={planMonthOptions(facts.thisMonth, value)}
          placeholder={empty}
          value={value ?? ""}
          onChange={(event) => onChange(event.target.value || null)}
        />
      )}
    </FormField>
  );

  const months = (
    shown: Exclude<
      PlanStarterDraft,
      { starter: "bigCost" | "selfEmployed" | "moveHome" | "haveChild" | "tryOne" | "nextYear" }
    >,
    hasEnd = true,
  ): ReactNode => (
    <>
      {month("from", shown.from, COPY.from, DATES.chooseMonth, (from) =>
        onDraft({ ...shown, from }),
      )}
      {hasEnd
        ? month("to", shown.to, COPY.until, COPY.forGood, (to) => onDraft({ ...shown, to }))
        : null}
    </>
  );

  const linePicker = (
    starter: "lowerPay" | "newPay" | "costUp" | "changeLine" | "stopLine",
    picked: PickedLine | null,
    label: string,
    onChange: (line: PickedLine | null) => void,
  ) => {
    const lines = linesForStarter(facts, starter);
    if (picked && !lines.some(({ ref }) => lineKey(ref) === lineKey(picked.ref))) {
      lines.push(picked);
    }
    return (
      <FormField required error={errorOf("line")} id={planFieldId("line")} label={label}>
        {(field) => (
          <Select
            {...controlProps(field)}
            options={lines.map(({ ref, name }) => ({ value: lineKey(ref), label: name }))}
            placeholder={COPY.chooseLine}
            value={picked ? lineKey(picked.ref) : ""}
            onChange={(event) =>
              onChange(lines.find(({ ref }) => lineKey(ref) === event.target.value) ?? null)
            }
          />
        )}
      </FormField>
    );
  };

  const fields = (): ReactNode => {
    switch (draft.starter) {
      case "bigCost": {
        const total = bigCostTotal(draft);
        return (
          <>
            {text(draft.name, COPY.costName, (name) => onDraft({ ...draft, name }))}
            {month("from", draft.month, COPY.costMonth, DATES.chooseMonth, (next) =>
              onDraft({ ...draft, month: next }),
            )}
            <RadioCardGroup
              id="plan-change-way"
              legend={COPY.way}
              options={[
                { value: "once", label: COPY.wayOnce },
                { value: "monthly", label: COPY.wayMonthly },
              ]}
              value={draft.way ?? ""}
              onValueChange={(way) =>
                onDraft({
                  ...draft,
                  way: way === "once" ? "once" : "monthly",
                  amount: null,
                  monthly: null,
                  payments: null,
                })
              }
              {...(errorOf("way") ? { error: errorOf("way") } : {})}
            />
            {draft.way === null
              ? null
              : money(
                  "amount",
                  draft.amount,
                  draft.way === "once" ? COPY.cost : COPY.paidNow,
                  (amount) => onDraft({ ...draft, amount }),
                )}
            {draft.way === "monthly" ? (
              <>
                {money("monthly", draft.monthly, COPY.monthly, (monthly) =>
                  onDraft({ ...draft, monthly }),
                )}
                <FormField
                  required
                  error={errorOf("payments")}
                  id={planFieldId("payments")}
                  label={COPY.payments}
                >
                  {(field) => (
                    <WholeNumberInput
                      {...controlProps(field)}
                      max={MAX_PAYMENTS}
                      min={1}
                      value={draft.payments}
                      onValueChange={(payments) => onDraft({ ...draft, payments })}
                    />
                  )}
                </FormField>
              </>
            ) : null}
            {total === null ? null : (
              <p className={totalLine()} data-testid="plan-total-paid" id="plan-total-paid">
                {COPY.totalPaid(total)}
                <span className={totalHint()}>{COPY.totalHint}</span>
              </p>
            )}
          </>
        );
      }
      case "lowerPay":
        return (
          <>
            {linePicker("lowerPay", draft.line, COPY.payLine, (line) =>
              onDraft({ ...draft, line }),
            )}
            {money(
              "amount",
              draft.amount,
              COPY.lowerPayAmount,
              (amount) => onDraft({ ...draft, amount }),
              {
                hint: isJointPlanLine(facts.lines, draft.line?.ref)
                  ? COPY.jointPayHint
                  : COPY.lowerPayHint,
              },
            )}
            {months(draft)}
          </>
        );
      case "newPay":
        return (
          <>
            {linePicker("newPay", draft.line, COPY.payLine, (line) =>
              onDraft(withPayLine(pay, draft, line, isJointPlanLine(facts.lines, line?.ref))),
            )}
            <PlanNewPay
              draft={draft}
              hasNotice={hasNotice}
              pay={pay}
              wrong={wrong}
              onDraft={onDraft}
            />
            {months(draft)}
          </>
        );
      case "selfEmployed":
        return (
          <PlanSelfEmployed
            draft={draft}
            hasNotice={hasNotice}
            offered={linesForStarter(facts, "selfEmployed")}
            thisMonth={facts.thisMonth}
            wrong={wrong}
            onDraft={onDraft}
          />
        );
      case "moveHome":
        return (
          <>
            {month("from", draft.month, PLAN_MOVE_HOME.month, DATES.chooseMonth, (next) =>
              onDraft({ ...draft, month: next }),
            )}
            <PlanMoveHome
              draft={draft}
              hasNotice={hasNotice}
              offered={linesForStarter(facts, "moveHome")}
              wrong={wrong}
              onDraft={onDraft}
            />
          </>
        );
      case "haveChild":
        return (
          <PlanHaveChild
            draft={draft}
            hasNotice={hasNotice}
            offered={linesForStarter(facts, "lowerPay")}
            pay={pay}
            thisMonth={facts.thisMonth}
            wrong={wrong}
            onDraft={onDraft}
          />
        );
      case "nextYear":
        return (
          <PlanNextYear
            draft={draft}
            hasChanges={hasNotice}
            sent={sent}
            totals={nextYear}
            onDraft={onDraft}
          />
        );
      case "tryOne":
        return nothingToTry ? (
          <p className={totalHint()}>{THINGS_TO_TRY.noLine}</p>
        ) : (
          <PlanTryOne
            draft={draft}
            facts={facts}
            offered={tryLines ?? []}
            words={tried ? tryResultWords(tried) : []}
            wrong={wrong}
            onDraft={onDraft}
          />
        );
      case "incomeStopped":
        return (
          <>
            <PlanLineChoices
              error={errorOf("line")}
              legend={COPY.incomeLines}
              offered={linesForStarter(facts, "incomeStopped")}
              picked={draft.lines}
              onPick={(lines) => onDraft({ ...draft, lines })}
            />
            {money(
              "amount",
              draft.stillIn,
              COPY.stillIn,
              (stillIn) => onDraft({ ...draft, stillIn }),
              { hint: COPY.stillInHint, optional: true },
            )}
            {months(draft)}
          </>
        );
      case "costUp":
        return (
          <>
            {linePicker("costUp", draft.line, COPY.line, (line) =>
              onDraft({
                ...draft,
                line,
                frequency: line ? lineFrequency(facts, line.ref) : draft.frequency,
              }),
            )}
            <SegmentedControl
              id="plan-change-by"
              legend={COPY.by}
              options={[
                { value: "amount", label: COPY.byAmount },
                { value: "percent", label: COPY.byPercent },
              ]}
              value={draft.by}
              onValueChange={(by) => onDraft({ ...draft, by, value: null })}
            />
            {draft.by === "amount" ? (
              <>
                {money(
                  "value",
                  draft.value,
                  COPY.newAmount,
                  (value) => onDraft({ ...draft, value }),
                  { hint: COPY.wholeAmount },
                )}
                {isOneOffLine(facts, draft.line?.ref) ? null : (
                  <PlanFrequencyField
                    value={draft.frequency}
                    onChange={(next) => onDraft({ ...draft, frequency: next })}
                  />
                )}
              </>
            ) : (
              <FormField
                required
                error={errorOf("value")}
                hint={COPY.percentHint(draft.from)}
                id={planFieldId("value")}
                label={COPY.percent}
              >
                {(field) => (
                  <PercentInput
                    {...controlProps(field)}
                    max={MAX_PLAN_PERCENT}
                    value={draft.value}
                    onValueChange={(value) => onDraft({ ...draft, value })}
                  />
                )}
              </FormField>
            )}
            {months(draft)}
          </>
        );
      case "changeLine":
        return (
          <>
            {linePicker("changeLine", draft.line, COPY.line, (line) =>
              onDraft({
                ...draft,
                line,
                frequency: line ? lineFrequency(facts, line.ref) : draft.frequency,
              }),
            )}
            {money(
              "amount",
              draft.amount,
              COPY.newAmount,
              (amount) => onDraft({ ...draft, amount }),
              { hint: COPY.wholeAmount },
            )}
            {isOneOffLine(facts, draft.line?.ref) ? null : (
              <PlanFrequencyField
                value={draft.frequency}
                onChange={(next) => onDraft({ ...draft, frequency: next })}
              />
            )}
            {months(draft)}
          </>
        );
      case "stopLine":
        return (
          <>
            {linePicker("stopLine", draft.line, COPY.line, (line) => onDraft({ ...draft, line }))}
            {months(draft)}
          </>
        );
      case "addLine": {
        const once = draft.frequency === "once";
        return (
          <>
            {text(draft.name, COPY.lineName, (name) => onDraft({ ...draft, name }))}
            <SegmentedControl
              hideLegend
              id="plan-change-direction"
              legend={`${COPY.moneyIn} or ${COPY.moneyOut.toLowerCase()}`}
              options={[
                { value: "out", label: COPY.moneyOut },
                { value: "in", label: COPY.moneyIn },
              ]}
              value={draft.isIncome ? "in" : "out"}
              onValueChange={(way) =>
                onDraft({
                  ...draft,
                  isIncome: way === "in",
                  category: way === "in" ? "income" : "expenses",
                  isEssential: defaultEssential(way === "in" ? "income" : "expenses"),
                })
              }
            />
            {draft.isIncome ? null : (
              <FormField id="plan-change-category" label={COPY.category}>
                {(field) => (
                  <Select
                    {...controlProps(field)}
                    options={[...new Set([...categories, draft.category])].map((value) => ({
                      value,
                      label: categoryLabel(value),
                    }))}
                    value={draft.category}
                    onChange={({ target: { value: category } }) =>
                      onDraft({ ...draft, category, isEssential: defaultEssential(category) })
                    }
                  />
                )}
              </FormField>
            )}
            {money("amount", draft.amount, COPY.amount, (amount) => onDraft({ ...draft, amount }))}
            <FormField id="plan-change-frequency" label={COPY.frequency}>
              {(field) => (
                <Select
                  {...controlProps(field)}
                  options={[...BUDGET_FREQUENCY_OPTIONS, { value: "once", label: COPY.once }]}
                  value={draft.frequency}
                  onChange={(event) => {
                    const next = oneOf(FREQUENCIES, event.target.value) ?? draft.frequency;
                    onDraft({ ...draft, frequency: next, to: next === "once" ? null : draft.to });
                  }}
                />
              )}
            </FormField>
            {months(draft, !once)}
            {draft.isIncome ? null : (
              <Checkbox
                checked={draft.isEssential}
                id="plan-change-essential"
                label={COPY.essential}
                onChange={(event) => onDraft({ ...draft, isEssential: event.target.checked })}
              />
            )}
          </>
        );
      }
    }
  };

  const title = planFormWords(draft);
  return (
    <form
      noValidate
      aria-labelledby="plan-change-heading"
      className={changeForm()}
      data-testid="plan-change-form"
      id="plan-change-form"
      onSubmit={submit}
    >
      <Heading as="h3" id="plan-change-heading" size="sm" tabIndex={-1}>
        {title.name}
      </Heading>
      <p className={totalHint()}>{title.detail}</p>
      {needsIncome ? <InlineAlert tone="info">{COPY.noIncomeLines}</InlineAlert> : null}
      {fields()}
      {draft.starter === "nextYear" && wrong[0] ? (
        <InlineAlert tone="info">{PLAN_FORM_PROBLEM[wrong[0]]}</InlineAlert>
      ) : null}
      {sent && problems.length === 0 && !hasRoom ? (
        <InlineAlert tone="info">{planFullWords(draft.starter)}</InlineAlert>
      ) : null}
      <FormActions>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {COPY.cancel}
        </Button>
        {nothingToTry || noRates ? null : (
          <Button type="submit" variant="secondary">
            {editing === null ? COPY.add : COPY.update}
          </Button>
        )}
      </FormActions>
    </form>
  );
};
