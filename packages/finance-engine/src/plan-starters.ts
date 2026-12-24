import { addBudgetMonths } from "./budget-dates.js";
import type { BudgetMonth } from "./budget-dates.js";
import { BUDGET_INCOME_CATEGORY } from "./budget-entry-names.js";
import { MAX_PLAN_CHANGES, MAX_PLAN_PERCENT, PLAN_MONTHS_AHEAD } from "./plan-change.js";
import type { PlanAddedLine, PlanChange, PlanFrequency, PlanLineRef } from "./plan-change.js";

export const PLAN_STARTERS = [
  "bigCost",
  "lowerPay",
  "incomeStopped",
  "costUp",
  "addLine",
  "changeLine",
  "stopLine",
] as const;
export type PlanStarter = (typeof PLAN_STARTERS)[number];

/** A budget line picked in a form. */
export interface PickedLine {
  ref: PlanLineRef;
  name: string;
}

/** The months a change runs. `to` is null while it carries on. */
export interface DraftMonths {
  from: BudgetMonth | null;
  to: BudgetMonth | null;
}

export type PlanStarterDraft =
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
  | "name"
  | "line"
  | "way"
  | "amount"
  | "monthly"
  | "payments"
  | "value"
  | "from"
  | "to";

export interface PlanDraftWords {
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

const positive = (amount: number | null): boolean => amount !== null && amount > 0;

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

  if (draft.starter === "bigCost") {
    check("name", draft.name.trim() !== "");
    check("from", inPlan(draft.month));
    check("way", draft.way !== null);
    if (draft.way === "monthly") {
      check("amount", draft.amount !== null && draft.amount >= 0);
      check("monthly", positive(draft.monthly));
      check(
        "payments",
        draft.payments !== null && Number.isInteger(draft.payments) && draft.payments >= 1,
      );
    } else {
      check("amount", positive(draft.amount));
    }
    return problems;
  }

  if (draft.starter === "addLine") {
    check("name", draft.name.trim() !== "");
    check("amount", positive(draft.amount));
  } else if (draft.starter === "incomeStopped") {
    check("line", draft.lines.length > 0);
    check("amount", draft.stillIn === null || draft.stillIn >= 0);
  } else {
    check("line", draft.line !== null);
  }
  if (draft.starter === "lowerPay" || draft.starter === "changeLine") {
    check("amount", draft.amount !== null && draft.amount >= 0);
  }
  if (draft.starter === "costUp") {
    check(
      "value",
      positive(draft.value) && (draft.by === "amount" || (draft.value ?? 0) <= MAX_PLAN_PERCENT),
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
  const spending = (over: Pick<PlanAddedLine, "name" | "amount" | "startMonth" | "endMonth">) => ({
    id: newId(),
    kind: "add" as const,
    category: "expenses",
    isIncome: false,
    isEssential: false,
    frequency: "monthly" as const,
    ...over,
  });

  if (draft.starter === "bigCost") {
    const { month, amount, monthly, payments } = draft;
    const name = draft.name.trim();
    if (month === null || amount === null) {
      return null;
    }
    if (draft.way === "once") {
      return [spending({ name, amount, startMonth: month, endMonth: month })];
    }
    if (monthly === null || payments === null) {
      return null;
    }
    const firstMonth = amount > 0 ? addBudgetMonths(month, 1) : month;
    return [
      ...(amount > 0
        ? [
            spending({
              name: words.firstPayment(name),
              amount,
              startMonth: month,
              endMonth: month,
            }),
          ]
        : []),
      spending({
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
  const frequency = draft.starter === "lowerPay" ? "monthly" : draft.frequency;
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

/** Whether these changes still fit in the plan. */
export function planHasRoomFor(
  changes: ReadonlyArray<PlanChange>,
  more: ReadonlyArray<PlanChange>,
): boolean {
  return changes.length + more.length <= MAX_PLAN_CHANGES;
}
