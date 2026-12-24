import type { BudgetMonth } from "./budget-dates.js";
import type { PlanChange } from "./plan-change.js";
import { lastPlanMonth, planDraftChanges, planDraftProblems } from "./plan-starters.js";
import type {
  PlanDraftField,
  PlanDraftOptions,
  PlanStarter,
  PlanStarterDraft,
} from "./plan-starters.js";

const NO_MONTHS = { from: null, to: null };

/** A form just opened: no amount, month, line or way to pay is suggested. */
export function emptyPlanDraft(starter: PlanStarter): PlanStarterDraft {
  switch (starter) {
    case "bigCost":
      return {
        starter,
        name: "",
        month: null,
        way: null,
        amount: null,
        monthly: null,
        payments: null,
      };
    case "lowerPay":
      return { starter, line: null, amount: null, ...NO_MONTHS };
    case "incomeStopped":
      return { starter, lines: [], stillIn: null, ...NO_MONTHS };
    case "costUp":
      return {
        starter,
        line: null,
        by: "amount",
        value: null,
        frequency: "monthly",
        ...NO_MONTHS,
      };
    case "addLine":
      return {
        starter,
        name: "",
        category: "expenses",
        isIncome: false,
        isEssential: false,
        amount: null,
        frequency: "monthly",
        ...NO_MONTHS,
      };
    case "changeLine":
      return { starter, line: null, amount: null, frequency: "monthly", ...NO_MONTHS };
    case "stopLine":
      return { starter, line: null, ...NO_MONTHS };
  }
}

/** The form that edits a saved change. */
export function planDraftOf(change: PlanChange): PlanStarterDraft {
  if (change.kind === "add") {
    const { name, category, isIncome, isEssential, amount, startMonth, endMonth } = change;
    const once = change.frequency === "monthly" && startMonth === endMonth;
    return {
      starter: "addLine",
      name,
      category,
      isIncome,
      isEssential,
      amount,
      frequency: once ? "once" : change.frequency,
      from: startMonth,
      to: once ? null : endMonth,
    };
  }
  const picked = {
    line: { ref: change.line, name: change.lineName },
    from: change.fromMonth,
    to: change.toMonth,
  };
  if (change.kind === "stop") {
    return { starter: "stopLine", ...picked };
  }
  return "percent" in change.to
    ? {
        starter: "costUp",
        by: "percent",
        value: change.to.percent,
        frequency: "monthly",
        ...picked,
      }
    : { starter: "changeLine", ...change.to, ...picked };
}

export interface PlanFormContext {
  thisMonth: BudgetMonth;
  /** The saved change being edited, or null for a new one. */
  editing: PlanChange | null;
}

function keepingSavedMonths(
  draft: PlanStarterDraft,
  { thisMonth, editing }: PlanFormContext,
): PlanStarterDraft {
  if (!editing || draft.starter === "bigCost") {
    return draft;
  }
  const was = planDraftOf(editing);
  if (was.starter === "bigCost") {
    return draft;
  }
  const { from, to } = draft;
  const keptFrom = from !== null && from === was.from && from < thisMonth;
  const inOrder = from !== null && to !== null && to >= from;
  const keptTo =
    to === was.to && inOrder && (to > lastPlanMonth(thisMonth) || (keptFrom && to < thisMonth));
  return {
    ...draft,
    from: keptFrom ? thisMonth : from,
    to: keptTo ? null : to,
  };
}

/** The fields to put right. A saved change keeps months that have passed or run past the plan. */
export const planFormProblems = (
  draft: PlanStarterDraft,
  context: PlanFormContext,
): Array<PlanDraftField> =>
  planDraftProblems(keepingSavedMonths(draft, context), context.thisMonth);

/** The changes a finished form stands for, by the same rule, or null while something is wrong. */
export function planFormChanges(
  draft: PlanStarterDraft,
  { thisMonth, editing, newId, words }: PlanFormContext & PlanDraftOptions,
): Array<PlanChange> | null {
  const context = { thisMonth, editing };
  const changes = planDraftChanges(keepingSavedMonths(draft, context), {
    thisMonth,
    newId: editing ? () => editing.id : newId,
    words,
  });
  if (!changes || !editing || draft.starter === "bigCost" || draft.from === null) {
    return changes;
  }
  const { from, to } = draft;
  const once = draft.starter === "addLine" && draft.frequency === "once";
  return changes.map((change) =>
    change.kind === "add"
      ? { ...change, startMonth: from, endMonth: once ? from : to }
      : { ...change, fromMonth: from, toMonth: to },
  );
}
