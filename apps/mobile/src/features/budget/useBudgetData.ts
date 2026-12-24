/**
 * What the Budget tab shows (E12 S10, plan 9.10b), as one state: loading, not set up, an error
 * with the reason and a way to try again (a failed read is never "No budget yet"), or ready with
 * the page. It reads the check-in's queries (accounts, details, profile) and the saved budget, each
 * once, and every figure, rank and rule comes from the engine's `selectBudgetPageFromRows`, which
 * web's Budget page calls the parts of too: the app adds, subtracts and compares no money.
 */
import {
  breathingRoomChoicesFromProfile,
  getUkMonth,
  selectBudgetPageFromRows,
} from "@flump/finance-engine/budget";
import type {
  BreathingRoomChoices,
  BudgetLinkableAccount,
  BudgetPageRows,
} from "@flump/finance-engine/budget";
import { useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { parseBudgetProfile, useBudgetEntriesQuery } from "../../data/budget";
import type { AppBudgetEntry, BudgetProfile } from "../../data/budget";
import { useCheckInQueries } from "../../data/checkIn";
import { classifyApiError } from "../../data/problems";
import type { ApiProblem } from "../../data/problems";
import { queryKeys } from "../../data/queryKeys";
import { useToday } from "../../device/useToday";
import { useCheckInData } from "../check-in/useCheckInData";

/** The page the engine builds from the rows, as `selectBudgetPageFromRows` returns it. */
export type BudgetPageState = ReturnType<typeof selectBudgetPageFromRows>;
/** One entry the page lists: a saved row, or a linked line the engine made. */
export type BudgetPageRow = BudgetPageState["rowsEveryMonth"][number];

export type BudgetDataState =
  | { status: "loading" }
  | { status: "notSetUp" }
  | { status: "error"; problem: ApiProblem; retry: () => void }
  | {
      status: "ready";
      page: BudgetPageState;
      /** What the page is worked out from, for the year plan. */
      rows: BudgetPageRows;
      /** The month the page counts. */
      month: string;
      /** The saved rows as the API sent them, by id: the version an edit sends, and who owns it. */
      saved: ReadonlyMap<string, AppBudgetEntry>;
      /** How the person pays for housing, for the housing row's tenure and link. */
      housingStatus: string | null;
      /** The person's own categories, for the editor's sections and the category choice. */
      customCategories: ReadonlyArray<string>;
      /** The whole rent, or what is paid towards a household, as saved; null when it is not. */
      monthlyHousingCost: number | null;
      /** Entries can be marked joint (a preference on the profile). */
      partnerMode: boolean;
      /** What Breathing room counts, as saved on the profile. */
      choices: BreathingRoomChoices;
      /** The accounts, to name the one a savings or debt line reads. */
      accounts: ReadonlyArray<BudgetLinkableAccount>;
    };

export function useBudgetData(now: () => Date = () => new Date()): BudgetDataState {
  const checkIn = useCheckInData(now);
  const { accounts, details, profile } = useCheckInQueries();
  const budget = useBudgetEntriesQuery();
  // The date the take-home reads its tax year from and the month the entries are counted in.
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
  const rows = useMemo(
    (): BudgetPageRows | null =>
      facts && b ? { accounts: a, details: d, budgetEntries: b, profile: facts, today } : null,
    [facts, a, d, b, today],
  );
  const page = useMemo(() => (rows ? selectBudgetPageFromRows(rows) : null), [rows]);
  const saved = useMemo(
    () => new Map((b ?? []).flatMap((row) => (row.id ? [[row.id, row] as const] : []))),
    [b],
  );

  // Not set up wins: the set-up screen shows whatever the budget read did.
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
  // A failed budget read is an error, never "No budget yet"; a refetch that fails keeps the page.
  if (budget.error && b === undefined && !budget.isFetching) {
    return { status: "error", problem: classifyApiError(budget.error), retry };
  }
  if (facts === null) {
    // The profile's budget facts hold a value this version cannot read (a newer backend's).
    const retryProfile = () =>
      void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    return { status: "error", problem: "outOfStep", retry: retryProfile };
  }
  if (!page || !rows || !facts) {
    return { status: "loading" };
  }
  return {
    status: "ready",
    page,
    rows,
    month: getUkMonth(today),
    saved,
    housingStatus: typeof facts.housingStatus === "string" ? facts.housingStatus : null,
    customCategories: (facts.customBudgetCategories ?? []).filter(
      (c): c is string => typeof c === "string",
    ),
    monthlyHousingCost: facts.monthlyHousingCost ?? null,
    partnerMode: facts.partnerMode === true,
    choices: breathingRoomChoicesFromProfile(facts),
    accounts: page.accounts,
  };
}
