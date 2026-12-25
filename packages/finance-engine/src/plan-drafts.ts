import type { BudgetEntryItem } from "./ai-context-pack.js";
import type { BudgetMonth } from "./budget-dates.js";
import type { PayPage } from "./pay-page.js";
import type { PlanChange, PlanLineRef } from "./plan-change.js";
import { planLineFor } from "./plan-changes.js";
import type { PlanBudgetLine } from "./plan-changes.js";
import { emptyHaveChildDraft, withHaveChild } from "./plan-have-child.js";
import type { MoveHomeDraft } from "./plan-move-home.js";
import { canWorkOutNewPay, withNewPay } from "./plan-new-pay.js";
import { nextYearChanges, nextYearOnSaved } from "./plan-next-year.js";
import { selfEmployedRates } from "./plan-self-employed.js";
import type { PlanStarter } from "./plan-starter-names.js";
import { lastPlanMonth, planDraftChanges, planDraftProblems } from "./plan-starters.js";
import type { PlanDraftField, PlanDraftOptions, PlanStarterDraft } from "./plan-starters.js";
import { tryDraftOnSaved } from "./plan-try.js";

type OwnedLine = PlanBudgetLine & { ownership?: string | null };

const NO_MONTHS = { from: null, to: null };

const NO_HOME = {
  rent: null,
  deposit: null,
  price: null,
  place: null,
  firstTime: null,
  tax: null,
  payBy: null,
  payment: null,
  rate: null,
  years: null,
};

/** The move after picking to rent or to buy: the other's figures go. */
export const withHomeWay = (draft: MoveHomeDraft, way: "rent" | "buy"): MoveHomeDraft => ({
  ...draft,
  ...NO_HOME,
  way,
});

/** A form just opened, with nothing suggested. `pay` is null when it could not be read. */
export function emptyPlanDraft(starter: PlanStarter, pay: PayPage | null): PlanStarterDraft {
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
    case "newPay":
      return {
        starter,
        line: null,
        joint: false,
        worksOut: pay !== null && canWorkOutNewPay(pay),
        by: null,
        hoursNow: null,
        hoursNew: null,
        salary: null,
        amount: null,
        ...NO_MONTHS,
      };
    case "selfEmployed":
      return {
        starter,
        month: null,
        lines: [],
        by: null,
        profit: null,
        firstMonths: {},
        profitAfter: null,
        jobFirst: null,
        jobLater: null,
        taxTaken: null,
        rates: selfEmployedRates(pay),
      };
    case "moveHome":
      return {
        starter,
        month: null,
        lines: [],
        way: null,
        ...NO_HOME,
        ukTax: pay?.worksOutPay === true,
        costs: null,
        sale: null,
        councilTax: null,
        energy: null,
      };
    case "haveChild":
      return emptyHaveChildDraft(pay);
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

/** Whether a line is shared, so its amount is more than one person's. */
export const isJointPlanLine = (
  lines: ReadonlyArray<OwnedLine>,
  ref: PlanLineRef | undefined,
): boolean => ref !== undefined && planLineFor(lines, ref)?.ownership === "joint";

/** An open form on the pay and budget saved now, which can change while the form is open. */
export const planDraftOnSaved = (
  draft: PlanStarterDraft,
  pay: PayPage,
  lines: ReadonlyArray<BudgetEntryItem>,
): PlanStarterDraft => {
  if (draft.starter === "tryOne") {
    return tryDraftOnSaved(draft, lines);
  }
  if (draft.starter === "selfEmployed") {
    return { ...draft, rates: selfEmployedRates(pay) };
  }
  if (draft.starter === "nextYear") {
    return nextYearOnSaved(draft, lines);
  }
  if (draft.starter === "newPay") {
    return withNewPay(pay, { ...draft, joint: isJointPlanLine(lines, draft.line?.ref) });
  }
  if (draft.starter === "moveHome" && draft.ukTax !== pay.worksOutPay) {
    const { tax, place, firstTime } = NO_HOME;
    return { ...draft, tax, place, firstTime, councilTax: null, ukTax: pay.worksOutPay };
  }
  return draft.starter === "haveChild"
    ? withHaveChild(pay, draft, ({ ref }) => isJointPlanLine(lines, ref))
    : draft;
};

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
  if (!editing || !("from" in draft)) {
    return draft;
  }
  const was = planDraftOf(editing);
  if (!("from" in was)) {
    return draft;
  }
  const { from, to } = draft;
  const last = lastPlanMonth(thisMonth);
  const inOrder = from !== null && to !== null && to >= from;
  const sameFrom = from !== null && from === was.from;
  const keptFrom = sameFrom && (from < thisMonth || (from > last && (to === null || inOrder)));
  const keptTo = to === was.to && inOrder && (to > last || (keptFrom && to < thisMonth));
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
  if (!changes || !editing || !("from" in draft) || draft.from === null) {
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

/** The changes to show while a form is being filled in. */
export const planChangesSoFar = (
  draft: PlanStarterDraft,
  options: PlanFormContext & PlanDraftOptions,
): Array<PlanChange> =>
  draft.starter === "nextYear"
    ? nextYearChanges(draft, options.newId, options.words)
    : (planFormChanges(draft, options) ?? []);
