/**
 * What the Mortgage estimates screen shows (E12 S22, plan 9.10h), as one state: loading, not set
 * up, an error with the reason and a way to try again (a failed read is never an empty page), or
 * ready with the saved half. It reads the check-in's queries (accounts, details, profile) and the
 * saved budget, each once, as `useMortgageData` and `useBudgetData` do. Every figure comes from the
 * engine's `selectMortgageEstimatesFromRows`, which builds the same figures web's page reads from
 * its picture: the app adds, subtracts and compares no money.
 */
import { selectMortgageEstimatesFromRows } from "@flump/finance-engine/mortgage-estimates";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { parseStripProfile, useBudgetEntriesQuery } from "../../data/budget";
import type { StripProfile } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";
import { queryKeys } from "../../data/queryKeys";
import { useToday } from "../../device/useToday";
import { useCheckInData } from "../check-in/useCheckInData";

/** The saved half, as the engine returns it from the four reads. */
export type MortgageEstimatesPage = ReturnType<typeof selectMortgageEstimatesFromRows>;

export type MortgageEstimatesDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | { status: "ready"; saved: MortgageEstimatesPage };

export function useMortgageEstimatesData(
  now: () => Date = () => new Date(),
): MortgageEstimatesDataState {
  const checkIn = useCheckInData(now);
  const { accounts, details, profile } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  // The date the take-home reads its tax year from, and the month its entries are counted in.
  const today = useToday(now);
  const queryClient = useQueryClient();
  const a = accounts.data;
  const d = details.data;
  const p = profile.data;
  const b = budget.data;
  const ready = checkIn.status === "ready";
  const facts = useMemo((): StripProfile | null | undefined => {
    if (!ready) {
      return undefined;
    }
    return parseStripProfile(p);
  }, [ready, p]);
  const saved = useMemo(() => {
    if (!facts || !b) {
      return null;
    }
    return selectMortgageEstimatesFromRows({
      accounts: a,
      details: d,
      budgetEntries: b,
      profile: facts,
      today,
    });
  }, [facts, a, d, b, today]);

  if (checkIn.status === "notSetUp") {
    return checkIn;
  }
  // One Try again reads again whatever failed, the check-in's reads and the budget alike.
  const retry = () => {
    if (checkIn.status === "error") {
      checkIn.retry();
    }
    if (budget.error) {
      void budget.refetch();
    }
  };
  if (checkIn.status === "error") {
    return { ...checkIn, retry };
  }
  if (budget.error && b === undefined && !budget.isFetching) {
    return { status: "error", problem: classifyApiError(budget.error), retry };
  }
  if (facts === null) {
    // The profile holds a value this version cannot read (a newer backend's).
    const retryProfile = () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    return { status: "error", problem: "outOfStep", retry: retryProfile };
  }
  if (!saved) {
    return { status: "loading" };
  }
  return { status: "ready", saved };
}
