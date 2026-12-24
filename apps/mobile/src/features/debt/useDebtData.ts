/**
 * What the Debt screen shows (E12 S11, plan 9.10c), as one state: loading, not set up, an error
 * with the reason and a way to try again (a failed read is never "No debts added"), or ready with
 * the page. It reads the check-in's queries (accounts, details, profile) and the saved budget, for
 * the what-if's left over, each once, and every figure and rule comes from the engine's
 * `selectDebtPageFromRows`, which web's Debt page calls the parts of too: the app adds, subtracts
 * and compares no money.
 */
import type { AccountLines } from "@flump/finance-engine/accounts";
import { selectDebtPageFromRows } from "@flump/finance-engine/debt";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { parseBudgetProfile, useBudgetEntriesQuery } from "../../data/budget";
import type { BudgetProfile } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";
import { queryKeys } from "../../data/queryKeys";
import { useToday } from "../../device/useToday";
import { useAccountLines } from "../accounts/useAccountLines";
import { useCheckInData } from "../check-in/useCheckInData";

/** The page the engine builds from the rows, as `selectDebtPageFromRows` returns it. */
export type DebtPageState = ReturnType<typeof selectDebtPageFromRows>;

export type DebtDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | {
      status: "ready";
      page: DebtPageState;
      /** The balance over time, or null with too little saved to draw. */
      lines: AccountLines | null;
    };

export function useDebtData(now: () => Date = () => new Date()): DebtDataState {
  const checkIn = useCheckInData(now);
  const { accounts, details, profile } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  // The date the budget's take-home reads its tax year from, and the month its entries are counted in.
  const today = useToday(now);
  const queryClient = useQueryClient();
  const a = accounts.data;
  const d = details.data;
  const p = profile.data;
  const b = budget.data;
  const ready = checkIn.status === "ready";
  const facts = useMemo((): BudgetProfile | null | undefined => {
    if (!ready) {
      return undefined;
    }
    return parseBudgetProfile(p);
  }, [ready, p]);
  const page = useMemo(() => {
    if (!facts || !b) {
      return null;
    }
    return selectDebtPageFromRows({
      accounts: a,
      details: d,
      budgetEntries: b,
      profile: facts,
      today,
    });
  }, [facts, a, d, b, today]);
  const lines = useAccountLines("debt", {
    debts: page?.payoffAchievable && !page.aprUnknown ? page.debts : undefined,
    today,
  });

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
  // A failed budget read is an error, never "No debts added"; a refetch that fails keeps the page.
  if (budget.error && b === undefined && !budget.isFetching) {
    return { status: "error", problem: classifyApiError(budget.error), retry };
  }
  if (facts === null) {
    // The profile holds a value this version cannot read (a newer backend's).
    const retryProfile = () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    return { status: "error", problem: "outOfStep", retry: retryProfile };
  }
  if (!page) {
    return { status: "loading" };
  }
  return { status: "ready", page, lines };
}
