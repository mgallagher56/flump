/**
 * The saved retirement plan's one read and its one write (E12 S21, plan 9.10f):
 * `GET /retirement-plan` and `PUT /retirement-plan`, the same `/v1` routes web's Retirement plan
 * page uses, cached under `queryKeys.retirementPlan`. A person with no saved plan gets the
 * default plan with a null `updatedAt` (`retirement.controller.ts`), so a first save sends no
 * `If-Match`. Later saves send `If-Match` from the version last read, one save at a time.
 *
 * The plan joins the sealed offline cache as an optional read (ruling 1): only this page needs it,
 * so `startQuietPlanRead` fetches it once Home's reads have succeeded, and a phone without it still
 * restores the other reads; offline without it, only the Retirement page shows `Offline`.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  RetirementPlanDto,
  RetirementPlanResponse,
  UpsertRetirementPlanRequest,
} from "@flump/api-contract";
import type { RetirementPlanSaveBody } from "@flump/finance-engine/retirement";
import type { QueryClient } from "@tanstack/react-query";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useRef } from "react";
import { useApi } from "./ApiProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";

/**
 * The plan's fields the app reads, from the contract's own definitions, each allowed to be absent
 * (an older or newer backend must not stop the page). Never the person's id: `userId` and any field
 * the app does not know are dropped when the answer is read, so the sealed cache holds no id of the
 * person (`offlineCache.ts`).
 */
export const AppRetirementPlan = RetirementPlanDto.omit({ userId: true }).partial().strip();
export type AppRetirementPlan = ReturnType<typeof AppRetirementPlan.parse>;

/** The answer's envelope, `{ plan }`, read the same way. */
const AppRetirementPlanResponse = RetirementPlanResponse.extend({
  plan: AppRetirementPlan,
}).strip();

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** `GET /retirement-plan`: the saved plan, or the default plan when none is saved yet. */
export async function fetchRetirementPlan(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<AppRetirementPlan> {
  const answer = await need(api).request("/retirement-plan", {
    schema: AppRetirementPlanResponse,
    signal,
  });
  return answer.plan;
}

/** The query's options, shared by the screen and the shell's quiet read. */
const planQuery = (api: ApiClient | null) => ({
  queryKey: queryKeys.retirementPlan(),
  queryFn: ({ signal }: { signal: AbortSignal }) => fetchRetirementPlan(api, signal),
});

/** The one plan query. */
export function useRetirementPlan() {
  const api = useApi();
  return useQuery(planQuery(api));
}

/**
 * `PUT /retirement-plan`: parses with the strict `UpsertRetirementPlanRequest` before sending
 * (ruling 7: a contract-refused body never reaches the wire), attaches `If-Match` when a saved
 * version exists (never on a first save), and strips `userId` and unknown fields from the answer.
 */
export async function putRetirementPlan(
  api: ApiClient | null,
  body: RetirementPlanSaveBody,
  updatedAt: string | null | undefined,
): Promise<AppRetirementPlan> {
  const parsed = UpsertRetirementPlanRequest.parse(body);
  const ifMatch = ifMatchFor(updatedAt);
  const answer = await need(api).request("/retirement-plan", {
    method: "PUT",
    body: parsed,
    schema: AppRetirementPlanResponse,
    ...(ifMatch && { ifMatch }),
  });
  return AppRetirementPlan.parse(answer.plan);
}

/**
 * How a save ended: saved (the answer is in the query and invalidated so the sealed copy follows),
 * conflict (changed somewhere else: nothing saved, the plan read again) or failed (nothing
 * changed, including when the strict contract refuses the body before sending).
 */
type SaveRetirementPlanResult = "saved" | "conflict" | "failed";
export type SaveRetirementPlan = (
  body: RetirementPlanSaveBody,
) => Promise<SaveRetirementPlanResult>;

const isConflict = (error: unknown) => error instanceof BackendError && error.status === 412;

/**
 * Saves the retirement plan, one save at a time and in order, so each sends the version the one
 * before it returned and two quick saves never collide as a 412 (as `useSaveProfile`).
 */
export function useSaveRetirementPlan(): SaveRetirementPlan {
  const api = useApi();
  const queryClient = useQueryClient();
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  return useCallback(
    (body: RetirementPlanSaveBody) => {
      const key = queryKeys.retirementPlan();
      const run = async (): Promise<SaveRetirementPlanResult> => {
        const current = queryClient.getQueryData<AppRetirementPlan>(key);
        try {
          const saved = await putRetirementPlan(api, body, current?.updatedAt);
          queryClient.setQueryData<AppRetirementPlan>(key, AppRetirementPlan.parse(saved));
          await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
          return "saved";
        } catch (error) {
          if (!isConflict(error)) {
            return "failed";
          }
          // The saved plan is read again, so the form restarts from it and the next save sends it.
          await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
          return "conflict";
        }
      };
      const result = queue.current.then(run, run);
      queue.current = result.catch(() => undefined);
      return result;
    },
    [api, queryClient],
  );
}

/**
 * What the Retirement page tells `OfflineReading` about its plan (ruling 1): whether one is held,
 * the time Flump sent it (the sealed copy's own, which the shell's saved time leaves out), and the
 * way to drop it once it is past 7 days, so only this page shows `Offline`.
 */
export function usePlanReading() {
  const plan = useRetirementPlan();
  const queryClient = useQueryClient();
  const held = plan.data !== undefined;
  const onOwnTooOld = useCallback(() => {
    queryClient.removeQueries({ queryKey: queryKeys.retirementPlan(), exact: true });
  }, [queryClient]);
  return {
    readable: held,
    ownSavedAt: held ? plan.dataUpdatedAt : null,
    onOwnTooOld,
  };
}

/** The reads Home starts (`useHomeData`): once all have answered, the plan is read quietly. */
const HOME_READS = [
  queryKeys.accounts(),
  queryKeys.accountDetails(),
  queryKeys.userProfile(),
  queryKeys.checkIns(),
  queryKeys.budgetEntries(),
];
const HOME_KEYS = new Set(HOME_READS.map((key) => JSON.stringify(key)));

/**
 * The shell's quiet read of the plan (ruling 1): each time one of Home's reads succeeds while
 * `canRead()` (signed in; it says nothing of the connection, but a read just succeeded) and all
 * five hold an answer, the plan is fetched unless a fresh one is already held (the query's
 * `staleTime`), so the sealed copy keeps pace with the rest. A failure shows nowhere: the
 * Retirement page reads it again itself. Returns the way to stop.
 */
export function startQuietPlanRead(
  queryClient: QueryClient,
  api: () => ApiClient | null,
  canRead: () => boolean,
): () => void {
  return queryClient.getQueryCache().subscribe((event) => {
    if (event.type !== "updated" || event.action.type !== "success") {
      return;
    }
    // A value set by hand (the offline restore, a write's answer) is not one of Home's reads.
    if (event.action.manual) {
      return;
    }
    if (!HOME_KEYS.has(JSON.stringify(event.query.queryKey)) || !canRead()) {
      return;
    }
    const allAnswered = HOME_READS.every(
      (key) => queryClient.getQueryState(key)?.status === "success",
    );
    if (!allAnswered) {
      return;
    }
    // `prefetchQuery` never throws, and does nothing while a fresh plan is held or one is coming.
    void queryClient.prefetchQuery(planQuery(api()));
  });
}
