/**
 * What Home shows (E12 S5, plan 9.8; the strip since S5b, plan 9.8b), as one state: loading, not
 * set up, an error with the reason and a way to try again, or ready with the net worth hero (null
 * with no accounts yet) and the rows its section cards are worked out from. It reads the check-in's four queries
 * (`useCheckInData`) and the saved budget, each once, and every figure comes from an engine
 * selector that web's Home calls too: the app adds, subtracts and compares nothing.
 */
import type { HomeCardsRows } from "@flump/finance-engine/home-cards";
import {
  PortfolioSnapshot,
  selectNetWorth,
  selectNetWorthChange,
  selectNetWorthTrend,
  selectSavedNetWorthSeries,
} from "@flump/finance-engine/net-worth";
import type {
  FigureWorking,
  NetWorthChange,
  NetWorthLeftOut,
  NetWorthTrend,
} from "@flump/finance-engine/net-worth";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { parseStripProfile, useBudgetEntriesQuery } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { classifyApiError } from "../../data/problems";
import { queryKeys } from "../../data/queryKeys";
import { useToday } from "../../device/useToday";
import { useCheckInData } from "../check-in/useCheckInData";
import type { CheckInDataState } from "../check-in/useCheckInData";

interface NetWorthHero {
  /** Today's net worth under the person's choices. */
  netWorth: number;
  /** Against the latest recorded month before this one; null when none is recorded. */
  change: NetWorthChange | null;
  /**
   * The bars for the last recorded months, fitted (A3), with today's figure as the last bar when
   * this month has no check-in yet; null with no recorded month.
   */
  trend: NetWorthTrend | null;
  /** The engine's working for the figure (W5), from the same calculation. */
  working: FigureWorking;
  /** What the figure leaves out, in display order. */
  leftOut: Array<NetWorthLeftOut>;
  /** Net worth counts the person's own home estimate (web's `homeCounted`). */
  homeCounted: boolean;
  /** The Europe/London month, "YYYY-MM". */
  currentMonth: string;
}

/**
 * The saved rows Home's section cards and the home screen widgets are worked out from, or out of
 * step when the profile's facts do not parse (a newer backend's value): then only the cards say so,
 * and the hero and the check-in row stay.
 */
type HomeRowsState =
  | { status: "ready"; value: Omit<HomeCardsRows, "taxRecords"> }
  | { status: "outOfStep"; retry: () => void };

export type HomeDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | Extract<CheckInDataState, { status: "error" }>
  /**
   * `hero` is null with no accounts yet: an empty prompt, never £0. `rows` are the rows
   * web's Home reads, less the tax records, which only Home's cards need.
   */
  | {
      status: "ready";
      hero: NetWorthHero | null;
      /** Some accounts are closed: with no open one there is still a history to see. */
      hasClosed: boolean;
      rows: HomeRowsState;
    };

type Rows<T> = T extends { data?: infer D } ? NonNullable<D> : never;
type Accounts = Rows<ReturnType<typeof useCheckInQueries>["accounts"]>;
type Details = Rows<ReturnType<typeof useCheckInQueries>["details"]>;

/** The hero from the saved rows, as web's Home loader and `HomeDashboard` build it. */
function selectNetWorthHero(
  accounts: Accounts,
  closedAccounts: Accounts,
  details: Details,
  basis: Parameters<typeof selectNetWorth>[1],
  currentMonth: string,
): NetWorthHero | null {
  if (accounts.length === 0) {
    return null;
  }
  const totals = selectNetWorth(new PortfolioSnapshot([...accounts], [...details]), basis);
  const series = selectSavedNetWorthSeries(
    [...accounts, ...closedAccounts],
    details,
    currentMonth,
    basis,
  );
  return {
    netWorth: totals.netWorth,
    change: selectNetWorthChange(totals.netWorth, series, currentMonth),
    // Fitted across the recorded months, with today's figure as the last bar when this month has
    // no check-in yet (A3, G7, G8), as web's Home loader builds it.
    trend: selectNetWorthTrend(series, {
      now: { month: currentMonth, netWorth: totals.netWorth },
    }),
    working: totals.workings.netWorth,
    leftOut: totals.leftOut,
    homeCounted: totals.homeEstimate > 0 && !totals.leftOut.includes("property"),
    currentMonth,
  };
}

type HomeData = {
  home: HomeDataState;
  checkIn: CheckInDataState;
};

export function useHomeData(now: () => Date = () => new Date()): HomeData {
  const checkIn = useCheckInData(now);
  // The same cached answers the check-in state was built from, typed as the API sends them.
  const { accounts, closedAccounts, details, profile } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  // The date the cards' take-home reads its tax year from, once per screen, as the check-in does.
  const today = useToday(now);
  const ready = checkIn.status === "ready" ? checkIn.inputs : null;
  const a = accounts.data;
  const d = details.data;
  const p = profile.data;
  const b = budget.data;
  const hero = useMemo(
    () =>
      ready && a && d ? selectNetWorthHero(a, closedAccounts, d, ready.basis, ready.month) : null,
    [ready, a, closedAccounts, d],
  );
  const queryClient = useQueryClient();
  const rows = useMemo((): HomeRowsState | null => {
    if (!ready || !b) {
      return null;
    }
    const facts = parseStripProfile(p);
    if (!facts) {
      const retry = () => void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
      return { status: "outOfStep", retry };
    }
    const value = {
      accounts: a,
      closedAccounts,
      accountDetails: d,
      budgetEntries: b,
      profile: facts,
      completedSteps: p?.setupChecklistCompletedSteps,
      today,
    };
    return { status: "ready", value };
  }, [ready, a, closedAccounts, d, p, b, today, queryClient]);
  // Not set up wins: the set-up screen shows whatever the budget read did.
  if (checkIn.status === "notSetUp") {
    return { home: checkIn, checkIn };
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
    return { home: { ...checkIn, retry }, checkIn };
  }
  // A failed budget read is Home's error, never the budget prompt; a refetch that fails keeps the
  // cards on screen, as the check-in's reads do.
  if (budget.error && b === undefined && !budget.isFetching) {
    return { home: { status: "error", problem: classifyApiError(budget.error), retry }, checkIn };
  }
  if (checkIn.status !== "ready" || !rows) {
    return { home: { status: "loading" }, checkIn };
  }
  return {
    home: { status: "ready", hero, hasClosed: closedAccounts.length > 0, rows },
    checkIn,
  };
}
