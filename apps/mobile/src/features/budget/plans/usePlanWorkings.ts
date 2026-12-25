import { isBudgetEmpty, PortfolioSnapshot } from "@flump/finance-engine/budget";
import {
  comparePlan,
  planBreathingRoom,
  planLineFor,
  yearPlanFactsFromRows,
} from "@flump/finance-engine/plans";
import type { PlanChange, YearPlanFacts } from "@flump/finance-engine/plans";
import { useMemo } from "react";
import type { BudgetDataState } from "../useBudgetData";

export type ReadyBudget = Extract<BudgetDataState, { status: "ready" }>;

export function usePlanFacts({ rows }: ReadyBudget): YearPlanFacts {
  return useMemo(() => yearPlanFactsFromRows(rows), [rows]);
}

export const hasNoBudget = ({ saved, page }: ReadyBudget): boolean =>
  isBudgetEmpty([...saved.values()]) && page.budgetRowsEveryMonth.length === 0;

const stopsIncomeIn = ({ lines }: YearPlanFacts, change: PlanChange): boolean =>
  change.kind === "stop" && planLineFor(lines, change.line)?.isIncome === true;

export function usePlanWorkings(
  { rows, choices }: ReadyBudget,
  facts: YearPlanFacts,
  changes: ReadonlyArray<PlanChange>,
) {
  return useMemo(() => {
    const comparison = comparePlan(facts, changes);
    const snapshot = new PortfolioSnapshot([...(rows.accounts ?? [])], [...(rows.details ?? [])]);
    return {
      comparison,
      breathingRoom: planBreathingRoom(facts, changes, comparison.periods[0], snapshot, choices),
      stopsIncome: changes.some((change) => stopsIncomeIn(facts, change)),
      hasLinkedLines: facts.lines.some(({ linked }) => linked !== undefined),
    };
  }, [rows, choices, facts, changes]);
}
