/**
 * What the Retirement screen shows (E12 S21, plan 9.10f), as one state: loading, not set up, an
 * error with the reason and a way to try again (a failed read is never the hero's prompt),
 * offline with no sealed plan (ruling 1: only this page shows `Offline`), or ready with the page.
 * It reads the check-in's queries (accounts, details, profile), the saved budget and the saved
 * plan, each once. Every figure and sentence comes from the engine (`retirementArgsFromRows`,
 * `selectRetirementPage`), which web's Retirement plan page calls too: the app adds, subtracts and
 * compares no money.
 */
import {
  isRetirementSelfEmployed,
  retirementArgsFromRows,
  retirementWorkplaceSalaryNotSet,
  selectRetirementPage,
} from "@flump/finance-engine/retirement";
import type {
  BuildRetirementPlanInputArgs,
  RetirementPage,
  RetirementPeriod,
} from "@flump/finance-engine/retirement";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { formatWholePounds } from "../../components/Money/Money";
import { useBudgetEntriesQuery } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";
import { parseRetirementProfile } from "../../data/profile";
import { queryKeys } from "../../data/queryKeys";
import { useRetirementPlan } from "../../data/retirementPlan";
import type { AppRetirementPlan } from "../../data/retirementPlan";
import { useToday } from "../../device/useToday";
import { useCheckInData } from "../check-in/useCheckInData";

/** Whole pounds, the formatter the engine's estimate sentences take (web's `wholePoundsText`). */
export const retirementPounds = (value: number): string => formatWholePounds(value);

export interface RetirementReady {
  page: RetirementPage;
  /** The saved data for the engine, as web builds it; the what-if lays its inputs over it. */
  planArgs: BuildRetirementPlanInputArgs;
  /** The saved plan as read, for "Your plan details". */
  savedPlan: AppRetirementPlan;
  /** The day the plan is worked out from, read once per screen. */
  today: Date;
  isSelfEmployed: boolean;
  workplaceSalaryNotSet: boolean;
}

export type RetirementDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "offline" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | ({ status: "ready" } & RetirementReady);

export function useRetirementData({
  offline,
  now = () => new Date(),
  period = "year",
  countSpendingSteps = false,
  countFinalSalary = false,
  countLifetimeIsaBonus = false,
}: {
  /** Restored without reaching Flump: with no sealed plan, this page alone shows `Offline`. */
  offline: boolean;
  now?: () => Date;
  /** The period the income figures are for. */
  period?: RetirementPeriod;
  /** Count the plan's spending changes (`retirementSpendingByAge`). Off when left out. */
  countSpendingSteps?: boolean;
  /** Count final salary pensions (`retirementFinalSalary`). Off when left out. */
  countFinalSalary?: boolean;
  /** Add the bonus to Lifetime ISA payments (`retirementLifetimeIsa`). Off when left out. */
  countLifetimeIsaBonus?: boolean;
}): RetirementDataState {
  const checkIn = useCheckInData(now);
  const { accounts, details, profile } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  const plan = useRetirementPlan();
  // The day the plan is worked out from, once per screen, as web reads it once per load.
  const today = useToday(now);
  const queryClient = useQueryClient();
  const a = accounts.data;
  const d = details.data;
  const b = budget.data;
  const savedPlan = plan.data;
  const ready = checkIn.status === "ready";
  const facts = useMemo(
    () => (ready ? parseRetirementProfile(profile.data) : undefined),
    [ready, profile.data],
  );
  const built = useMemo(() => {
    if (!facts || !a || !d || !b || !savedPlan) {
      return null;
    }
    const planArgs = {
      ...retirementArgsFromRows(
        { userProfile: facts, accounts: a, budgetEntries: b, retirementPlan: savedPlan },
        today,
      ),
      countSpendingSteps,
      countFinalSalary,
      countLifetimeIsaBonus,
    };
    return {
      planArgs,
      page: selectRetirementPage({
        planArgs,
        accountDetails: d,
        formatPounds: retirementPounds,
        period,
      }),
    };
  }, [
    facts,
    a,
    d,
    b,
    savedPlan,
    today,
    period,
    countSpendingSteps,
    countFinalSalary,
    countLifetimeIsaBonus,
  ]);

  if (checkIn.status === "notSetUp" || checkIn.status === "error") {
    return checkIn;
  }
  // Restored offline with no sealed plan (none saved yet on this phone, too old, or unreadable).
  if (offline && savedPlan === undefined) {
    return { status: "offline" };
  }
  for (const query of [budget, plan]) {
    if (query.error && query.data === undefined && !query.isFetching) {
      return {
        status: "error",
        problem: classifyApiError(query.error),
        retry: () => void query.refetch(),
      };
    }
  }
  if (facts === null) {
    const retryProfile = () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    return { status: "error", problem: "outOfStep", retry: retryProfile };
  }
  if (!built || !facts || !savedPlan) {
    return { status: "loading" };
  }
  return {
    status: "ready",
    ...built,
    savedPlan,
    today,
    isSelfEmployed: isRetirementSelfEmployed(facts),
    workplaceSalaryNotSet: retirementWorkplaceSalaryNotSet(facts),
  };
}
