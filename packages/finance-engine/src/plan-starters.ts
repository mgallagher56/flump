import { addBudgetMonths } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { BUDGET_INCOME_CATEGORY } from "./budget-entry-names.js";
import { MAX_PLAN_PERCENT, PLAN_MONTHS_AHEAD } from "./plan-change.js";
import type { PlanChange, PlanFrequency } from "./plan-change.js";
import { isPositive, isZeroOrMore, spendingLine } from "./plan-draft-parts.js";
import type { DraftMonths, PickedLine } from "./plan-draft-parts.js";
import { haveChildChanges, haveChildProblems } from "./plan-have-child.js";
import type { HaveChildDraft, HaveChildField, HaveChildWords } from "./plan-have-child.js";
import { moveHomeChanges, moveHomeProblems } from "./plan-move-home.js";
import type { MoveHomeDraft, MoveHomeField, MoveHomeWords } from "./plan-move-home.js";
import { newPayProblems } from "./plan-new-pay.js";
import type { NewPayDraft, NewPayField } from "./plan-new-pay.js";
import { nextYearChanges, nextYearFields } from "./plan-next-year.js";
import type { NextYearDraft, NextYearField, NextYearWords } from "./plan-next-year.js";
import { selfEmployedChanges, selfEmployedProblems } from "./plan-self-employed.js";
import type {
  SelfEmployedDraft,
  SelfEmployedField,
  SelfEmployedWords,
} from "./plan-self-employed.js";
import { tryChanges, tryProblems } from "./plan-try.js";
import type { TryDraft, TryField, TryWords } from "./plan-try.js";

export type PlanStarterDraft =
  | NewPayDraft
  | SelfEmployedDraft
  | MoveHomeDraft
  | HaveChildDraft
  | TryDraft
  | NextYearDraft
  | {
      starter: "bigCost";
      name: string;
      month: BudgetMonth | null;
      /** Null until the person picks: neither way is chosen for them. */
      way: "once" | "monthly" | null;
      /** The whole cost, or the amount paid now. */
      amount: number | null;
      monthly: number | null;
      payments: number | null;
    }
  | ({ starter: "lowerPay"; line: PickedLine | null; amount: number | null } & DraftMonths)
  | ({
      starter: "incomeStopped";
      lines: ReadonlyArray<PickedLine>;
      /** Money that would still come in each month. Null when none was typed. */
      stillIn: number | null;
    } & DraftMonths)
  | ({
      starter: "costUp";
      line: PickedLine | null;
      by: "amount" | "percent";
      value: number | null;
      frequency: PlanFrequency;
    } & DraftMonths)
  | ({
      starter: "addLine";
      name: string;
      category: string;
      isIncome: boolean;
      isEssential: boolean;
      amount: number | null;
      /** `once` is paid in `from` alone. */
      frequency: PlanFrequency | "once";
    } & DraftMonths)
  | ({
      starter: "changeLine";
      line: PickedLine | null;
      amount: number | null;
      frequency: PlanFrequency;
    } & DraftMonths)
  | ({ starter: "stopLine"; line: PickedLine | null } & DraftMonths);

export type PlanDraftField =
  | NewPayField
  | SelfEmployedField
  | MoveHomeField
  | HaveChildField
  | TryField
  | NextYearField
  | "name"
  | "way"
  | "monthly"
  | "payments"
  | "value"
  | "to";

export interface PlanDraftWords
  extends MoveHomeWords, HaveChildWords, SelfEmployedWords, TryWords, NextYearWords {
  /** The names of lines a starter adds: the plan and the budget show them. */
  firstPayment: (name: string) => string;
  monthlyPayments: (name: string) => string;
  stillIn: string;
}

export interface PlanDraftOptions {
  thisMonth: BudgetMonth;
  newId: () => string;
  words: PlanDraftWords;
}

/** The fields still missing or wrong, in the form's order: empty when it can be used. */
export function planDraftProblems(
  draft: PlanStarterDraft,
  thisMonth: BudgetMonth,
): Array<PlanDraftField> {
  const problems: Array<PlanDraftField> = [];
  const check = (field: PlanDraftField, ok: boolean) => {
    if (!ok) {
      problems.push(field);
    }
  };
  const last = lastPlanMonth(thisMonth);
  const inPlan = (month: BudgetMonth | null): boolean =>
    month !== null && month >= thisMonth && month <= last;

  if (draft.starter === "moveHome") {
    return moveHomeProblems(draft, inPlan(draft.month));
  }
  if (draft.starter === "haveChild") {
    return haveChildProblems(draft, inPlan);
  }
  if (draft.starter === "selfEmployed") {
    return selfEmployedProblems(draft, last, inPlan);
  }
  if (draft.starter === "tryOne") {
    return tryProblems(draft, inPlan);
  }
  if (draft.starter === "nextYear") {
    return nextYearFields(draft);
  }
  if (draft.starter === "bigCost") {
    check("name", draft.name.trim() !== "");
    check("from", inPlan(draft.month));
    check("way", draft.way !== null);
    if (draft.way === "monthly") {
      check("amount", isZeroOrMore(draft.amount));
      check("monthly", isPositive(draft.monthly));
      check(
        "payments",
        draft.payments !== null && Number.isInteger(draft.payments) && draft.payments >= 1,
      );
    } else {
      check("amount", isPositive(draft.amount));
    }
    return problems;
  }

  if (draft.starter === "newPay") {
    problems.push(...newPayProblems(draft));
  } else if (draft.starter === "addLine") {
    check("name", draft.name.trim() !== "");
    check("amount", isPositive(draft.amount));
  } else if (draft.starter === "incomeStopped") {
    check("line", draft.lines.length > 0);
    check("amount", draft.stillIn === null || draft.stillIn >= 0);
  } else {
    check("line", draft.line !== null);
  }
  if (draft.starter === "lowerPay" || draft.starter === "changeLine") {
    check("amount", isZeroOrMore(draft.amount));
  }
  if (draft.starter === "costUp") {
    check(
      "value",
      isPositive(draft.value) && (draft.by === "amount" || (draft.value ?? 0) <= MAX_PLAN_PERCENT),
    );
  }
  check("from", inPlan(draft.from));
  check(
    "to",
    draft.to === null || (inPlan(draft.to) && (draft.from === null || draft.to >= draft.from)),
  );
  return problems;
}

/** The last month a plan shows, and so the last one a change can name. */
export function lastPlanMonth(thisMonth: BudgetMonth): BudgetMonth {
  return addBudgetMonths(thisMonth, PLAN_MONTHS_AHEAD - 1);
}

/** The changes a finished form stands for, or null while something in it is missing or wrong. */
export function planDraftChanges(
  draft: PlanStarterDraft,
  { thisMonth, newId, words }: PlanDraftOptions,
): Array<PlanChange> | null {
  if (planDraftProblems(draft, thisMonth).length > 0) {
    return null;
  }
  if (draft.starter === "moveHome") {
    const { month } = draft;
    return month === null ? null : moveHomeChanges({ ...draft, month }, newId, words);
  }
  if (draft.starter === "haveChild") {
    return haveChildChanges(draft, lastPlanMonth(thisMonth), newId, words);
  }
  if (draft.starter === "selfEmployed") {
    return selfEmployedChanges(draft, thisMonth, lastPlanMonth(thisMonth), newId, words);
  }
  if (draft.starter === "tryOne") {
    return tryChanges(draft, thisMonth, newId, words);
  }
  if (draft.starter === "nextYear") {
    return nextYearChanges(draft, newId, words);
  }
  if (draft.starter === "bigCost") {
    const { month, amount, monthly, payments } = draft;
    const name = draft.name.trim();
    if (month === null || amount === null) {
      return null;
    }
    if (draft.way === "once") {
      return [spendingLine({ id: newId(), name, amount, startMonth: month, endMonth: month })];
    }
    if (monthly === null || payments === null) {
      return null;
    }
    const firstMonth = amount > 0 ? addBudgetMonths(month, 1) : month;
    return [
      ...(amount > 0
        ? [
            spendingLine({
              id: newId(),
              name: words.firstPayment(name),
              amount,
              startMonth: month,
              endMonth: month,
            }),
          ]
        : []),
      spendingLine({
        id: newId(),
        name: words.monthlyPayments(name),
        amount: monthly,
        startMonth: firstMonth,
        endMonth: addBudgetMonths(firstMonth, payments - 1),
      }),
    ];
  }

  const { from, to } = draft;
  if (from === null) {
    return null;
  }
  const months = { fromMonth: from, toMonth: to };
  const about = (line: PickedLine) => ({ id: newId(), line: line.ref, lineName: line.name });

  if (draft.starter === "incomeStopped") {
    return [
      ...draft.lines.map((line) => ({ ...about(line), kind: "stop" as const, ...months })),
      ...(draft.stillIn
        ? [
            {
              id: newId(),
              kind: "add" as const,
              name: words.stillIn,
              category: BUDGET_INCOME_CATEGORY,
              isIncome: true,
              isEssential: true,
              amount: draft.stillIn,
              frequency: "monthly" as const,
              startMonth: from,
              endMonth: to,
            },
          ]
        : []),
    ];
  }
  if (draft.starter === "addLine") {
    const { amount, frequency, category, isIncome, isEssential } = draft;
    if (amount === null) {
      return null;
    }
    const once = frequency === "once";
    return [
      {
        id: newId(),
        kind: "add",
        name: draft.name.trim(),
        category,
        isIncome,
        isEssential,
        amount,
        frequency: once ? "monthly" : frequency,
        startMonth: from,
        endMonth: once ? from : to,
      },
    ];
  }
  if (draft.line === null) {
    return null;
  }
  if (draft.starter === "stopLine") {
    return [{ ...about(draft.line), kind: "stop", ...months }];
  }
  if (draft.starter === "costUp") {
    const { value, by, frequency } = draft;
    if (value === null) {
      return null;
    }
    const change = by === "percent" ? { percent: value } : { amount: value, frequency };
    return [{ ...about(draft.line), kind: "amount", to: change, ...months }];
  }
  if (draft.amount === null) {
    return null;
  }
  const frequency = draft.starter === "changeLine" ? draft.frequency : "monthly";
  return [
    { ...about(draft.line), kind: "amount", to: { amount: draft.amount, frequency }, ...months },
  ];
}

/** Everything a big cost comes to, for "Total paid". Null until its amounts are typed. */
export function bigCostTotal(
  draft: Extract<PlanStarterDraft, { starter: "bigCost" }>,
): number | null {
  const { way, amount, monthly, payments } = draft;
  if (way === null || amount === null) {
    return null;
  }
  if (way === "once") {
    return amount;
  }
  return monthly === null || payments === null
    ? null
    : Math.round((amount + monthly * payments) * 100) / 100;
}
