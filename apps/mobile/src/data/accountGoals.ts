/**
 * Savings goals (owner, 10 Dec 2026): `GET /account-goals`, the same `/v1` route web's Savings
 * loader reads, and the three writes web's goal action sends: `POST /accounts/:id/goals` with an
 * idempotency key, `PATCH /account-goals/:id` with `If-Match` and `DELETE /account-goals/:id`.
 *
 * Each body is parsed by the contract's strict `AccountGoalRequest` before it is sent, and each
 * answer is read loosely (unknown fields ignored), as the other reads. Every answer updates the one
 * cached list; a 412 reads it again. Goals are not sealed for offline reading: their labels are
 * names the backend encrypts, so they stay off the device.
 */
import { BackendError, isAreaClosed } from "@flump/api-client";
import type { ApiClient, BackendErrorKind } from "@flump/api-client";
import {
  AccountGoalDto,
  AccountGoalListResponse,
  AccountGoalRequest,
  AccountGoalResponse,
  DeleteAccountGoalResponse,
} from "@flump/api-contract";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useMemo } from "react";
import { useApi } from "./ApiProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";
import { writeAnswer } from "./writeAnswer";

/** A goal as the app reads it: its id and account are required, the rest may be absent. */
const AppGoalFields = AccountGoalDto.partial().required({ id: true, accountId: true });
const AppGoalRow = AppGoalFields.loose();
type AppGoalRow = ReturnType<typeof AppGoalFields.parse>;
const ListAnswer = AccountGoalListResponse.extend({ goals: AppGoalRow.array() }).loose();
const GoalAnswer = AccountGoalResponse.extend({ goal: AppGoalRow }).loose();

/** One saved goal as the app holds it: a missing amount, date or label is null. */
export interface AppGoal {
  id: string;
  accountId: string;
  targetAmount: number | null;
  targetDate: string | null;
  label: string | null;
  /** The goal's version, sent back as `If-Match` on a change. */
  updatedAt: string | null;
}

const asGoal = (row: AppGoalRow): AppGoal => ({
  id: row.id,
  accountId: row.accountId,
  targetAmount: row.targetAmount ?? null,
  targetDate: row.targetDate ?? null,
  label: row.label ?? null,
  updatedAt: row.updatedAt ?? null,
});

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** `GET /account-goals`: every goal of the person's, oldest first (at most 100, one page). */
export async function fetchAccountGoals(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<Array<AppGoal>> {
  const answer = await need(api).request("/account-goals", { schema: ListAnswer, signal });
  return answer.goals.map(asGoal);
}

export interface AccountGoalsQuery {
  data?: Array<AppGoal>;
  error: unknown;
  errorUpdatedAt: number;
  isFetching: boolean;
  refetch(): void;
}

/** The saved goals, cached under their one key. `enabled: false` (offline) sends nothing. */
export function useAccountGoalsQuery({
  enabled = true,
}: { enabled?: boolean } = {}): AccountGoalsQuery {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.accountGoals(),
    queryFn: ({ signal }) => fetchAccountGoals(api, signal),
    enabled,
  });
}

/**
 * Reads the goals again, for a screen's pull to refresh. Only a query in use and switched on is
 * read, so offline it sends nothing.
 */
export function useRefreshAccountGoals(): () => Promise<void> {
  const queryClient = useQueryClient();
  return useCallback(
    () => queryClient.refetchQueries({ queryKey: queryKeys.accountGoals(), type: "active" }),
    [queryClient],
  );
}

/** What the goal form gives, as web's `GoalFormValues` less the account. */
interface GoalValues {
  label: string | null;
  targetAmount: number | null;
  targetDate: string | null;
}

/** The body for a create or a change: every field named, so a change can clear one. */
const goalBody = (values: GoalValues) =>
  AccountGoalRequest.parse({
    label: values.label,
    targetAmount: values.targetAmount,
    targetDate: values.targetDate,
  });

/**
 * How a write ended: saved (the answer is in the cached list), conflict (412: changed somewhere
 * else, the list read again), gone (404 on a change: removed somewhere else, so taken out of the
 * list), limit (409: the most goals Flump keeps), exists (409: the debt already has a paid-off-by
 * month, set on another device; the list is read again) or failed with its kind.
 */
export type GoalWriteResult =
  | { status: "saved" }
  | { status: "conflict" }
  | { status: "gone" }
  | { status: "limit" }
  | { status: "exists" }
  | { status: "failed"; kind: BackendErrorKind | "unknown" };

const failure = (error: unknown): GoalWriteResult => {
  if (error instanceof BackendError) {
    if (error.status === 412) {
      return { status: "conflict" };
    }
    if (error.status === 409 && error.code === "goal_limit_reached") {
      return { status: "limit" };
    }
    if (error.status === 409 && error.code === "goal_payoff_exists") {
      return { status: "exists" };
    }
    return { status: "failed", kind: error.kind };
  }
  return { status: "failed", kind: "unknown" };
};

export interface AccountGoalWrites {
  /** `idempotencyKey`: one per add the person makes, the same on its retries. */
  add(accountId: string, values: GoalValues, idempotencyKey: string): Promise<GoalWriteResult>;
  update(id: string, values: GoalValues): Promise<GoalWriteResult>;
  remove(id: string): Promise<GoalWriteResult>;
}

const key = queryKeys.accountGoals();

/**
 * The three goal writes. Each answer is written into the one cached list, so the Savings screen
 * and the account screen follow at once.
 */
export function useAccountGoalWrites(): AccountGoalWrites {
  const api = useApi();
  const queryClient = useQueryClient();
  const setRows = useCallback(
    (change: (rows: Array<AppGoal>) => Array<AppGoal>) =>
      writeAnswer<Array<AppGoal>>(queryClient, key, (rows) => change(rows ?? [])),
    [queryClient],
  );
  const reread = useCallback(
    () => queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined),
    [queryClient],
  );
  const add = useCallback(
    async (accountId: string, values: GoalValues, idempotencyKey: string) => {
      try {
        const body = goalBody(values);
        const answer = await need(api).request(`/accounts/${encodeURIComponent(accountId)}/goals`, {
          method: "POST",
          body,
          schema: GoalAnswer,
          idempotencyKey,
        });
        const created = asGoal(answer.goal);
        // A retry of an add that landed answers with the same goal: it replaces, never doubles.
        await setRows((rows) => [...rows.filter((row) => row.id !== created.id), created]);
        return { status: "saved" } as const;
      } catch (error) {
        const result = failure(error);
        if (result.status === "exists") {
          // Another device set the debt's month first: read it before the screen says it shows.
          await reread();
          return result;
        }
        // A POST that lost its answer may still have landed: read the list again so it shows if
        // it did. Not awaited, so the sheet says the add failed at once.
        void reread();
        return result;
      }
    },
    [api, setRows, reread],
  );
  const update = useCallback(
    async (id: string, values: GoalValues) => {
      const current = queryClient.getQueryData<Array<AppGoal>>(key)?.find((row) => row.id === id);
      const ifMatch = ifMatchFor(current?.updatedAt);
      try {
        const body = goalBody(values);
        const answer = await need(api).request(`/account-goals/${encodeURIComponent(id)}`, {
          method: "PATCH",
          body,
          schema: GoalAnswer,
          ...(ifMatch && { ifMatch }),
        });
        const saved = asGoal(answer.goal);
        await setRows((rows) => rows.map((row) => (row.id === id ? saved : row)));
        return { status: "saved" } as const;
      } catch (error) {
        if (error instanceof BackendError && error.status === 404 && !isAreaClosed(error)) {
          // Removed somewhere else: it leaves the list, and the sheet says so.
          await setRows((rows) => rows.filter((row) => row.id !== id));
          return { status: "gone" } as const;
        }
        const result = failure(error);
        if (result.status === "conflict" || result.status === "exists") {
          await reread();
        }
        return result;
      }
    },
    [api, queryClient, setRows, reread],
  );
  const remove = useCallback(
    async (id: string) => {
      try {
        await need(api).request(`/account-goals/${encodeURIComponent(id)}`, {
          method: "DELETE",
          schema: DeleteAccountGoalResponse.loose(),
          allowEmpty: true,
        });
      } catch (error) {
        // The goal stays: the server still has it. One already gone is gone.
        if (!(error instanceof BackendError && error.status === 404) || isAreaClosed(error)) {
          return failure(error);
        }
      }
      await setRows((rows) => rows.filter((row) => row.id !== id));
      return { status: "saved" } as const;
    },
    [api, setRows],
  );
  return useMemo(() => ({ add, update, remove }), [add, update, remove]);
}
