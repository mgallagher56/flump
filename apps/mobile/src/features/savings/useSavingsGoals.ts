/**
 * The person's savings goals (owner, 10 Dec 2026) as one state, for the Savings screen and each
 * account screen: the saved goals (`GET /account-goals`) with the check-in's accounts and their
 * months, put through the engine's `selectSavingsGoals`, which web's Savings page calls too. The
 * app adds, subtracts and compares no money.
 *
 * A failed read is an error with a way to try again, never "no goals". Goals are not kept for
 * offline reading, so offline with none read yet is its own state.
 */
import {
  goalDateText,
  goalMonthOf,
  goalProgressText,
  goalSpentAtReachText,
  goalSpentTodayText,
  goalTimeText,
  goalTitle,
  selectSavingsGoals,
} from "@flump/finance-engine/savings";
import type { SavingsGoals, SavingsGoalView } from "@flump/finance-engine/savings";
import { formatCurrency } from "@flump/format";
import { useMemo, useState } from "react";
import type { GoalItem } from "../../components/SavingsGoals/SavingsGoals";
import { useAccountGoalsQuery } from "../../data/accountGoals";
import type { AppGoal } from "../../data/accountGoals";
import { useCheckInQueries } from "../../data/checkIn";

/** Whole pounds, as web's goal lines: "£2,000". */
export const goalPounds = (value: number): string => formatCurrency(value);

/** One goal in the engine's words, as web's `GoalCard` lists them. */
export function goalItem(view: SavingsGoalView, showAccount: boolean): GoalItem {
  return {
    id: view.id,
    title: goalTitle(view),
    progress: goalProgressText(view, goalPounds),
    percent: view.percent,
    lines: [
      goalTimeText(view),
      goalDateText(view),
      goalSpentTodayText(view, goalPounds),
      goalSpentAtReachText(view, goalPounds),
    ].filter((line): line is string => line !== null),
    accountId: view.accountId,
    ...(showAccount && { accountName: view.accountName }),
  };
}

export type SavingsGoalsState =
  | { status: "loading" }
  | { status: "offline" }
  | { status: "error"; retry: () => void }
  | {
      status: "ready";
      /** The engine's goals on savings and investment accounts, with progress and spending. */
      figures: SavingsGoals;
      /** Every saved goal, for the form's starting values (and goals on other account types). */
      records: ReadonlyArray<AppGoal>;
    };

export function useSavingsGoals({
  offline = false,
  now = () => new Date(),
}: { offline?: boolean; now?: () => Date } = {}): SavingsGoalsState {
  const goals = useAccountGoalsQuery({ enabled: !offline });
  const { accounts, details } = useCheckInQueries();
  // The London month estimates count from, read once per screen.
  const [today] = useState(() => goalMonthOf(now()));
  const records = goals.data;
  const a = accounts.data;
  const d = details.data;
  const figures = useMemo(
    () =>
      records && a && d
        ? selectSavingsGoals({ accounts: a, details: d, goals: records, today })
        : null,
    [records, a, d, today],
  );
  if (records === undefined) {
    if (offline) {
      return { status: "offline" };
    }
    if (goals.error && !goals.isFetching) {
      return { status: "error", retry: () => void goals.refetch() };
    }
    return { status: "loading" };
  }
  if (!figures) {
    return { status: "loading" };
  }
  return { status: "ready", figures, records };
}
