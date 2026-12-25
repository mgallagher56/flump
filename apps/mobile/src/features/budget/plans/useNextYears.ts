import { NEXT_YEARS_AREAS, nextYearsFacts } from "@flump/finance-engine/plans";
import { useMemo } from "react";
import type { NextFewYearsProps } from "../../../components/NextFewYears/NextFewYears";
import { useAccountGoalsQuery } from "../../../data/accountGoals";
import { isFeatureOn, useFeatures } from "../../../data/features";
import { usePlanFacts } from "./usePlanWorkings";
import type { ReadyBudget } from "./usePlanWorkings";
import { usePlusAnswer } from "./usePlusAnswer";

type NextYears = Pick<
  NextFewYearsProps,
  "facts" | "goalsFailed" | "closed" | "plusOn" | "needsPlus"
>;

export function useNextYears(budget: ReadyBudget, offline: boolean): NextYears {
  const { rows } = budget;
  const { lines } = usePlanFacts(budget);
  const features = useFeatures({ enabled: !offline });
  const plus = usePlusAnswer(!offline);
  const closed = NEXT_YEARS_AREAS.filter((area) => !isFeatureOn(features, area));
  const readsGoals = !offline && !closed.includes("savingsGoals");
  const { data: goals, errorUpdatedAt } = useAccountGoalsQuery({ enabled: readsGoals });
  const goalsFailed = goals === undefined && (!readsGoals || errorUpdatedAt > 0);
  const ready = plus !== "waiting" && (goals !== undefined || goalsFailed);
  const facts = useMemo(
    () =>
      ready
        ? nextYearsFacts({
            now: rows.today,
            lines,
            accounts: rows.accounts ?? [],
            details: rows.details ?? [],
            goals: goals ?? [],
          })
        : null,
    [ready, rows, lines, goals],
  );
  return {
    facts,
    goalsFailed,
    closed,
    plusOn: isFeatureOn(features, "plus"),
    needsPlus: plus === "needed",
  };
}
