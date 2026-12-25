/**
 * The saved retirement plan's one read and its one write (E12 S21, plan 9.10f):
 * `GET /retirement-plan` and `PUT /retirement-plan`, the same `/v1` routes web's Retirement plan
 * page uses, cached under `queryKeys.retirementPlan`. A person with no saved plan gets the
 * default plan with a null `updatedAt` (`retirement.controller.ts`), so a first save sends no
 * `If-Match`. Later saves send `If-Match` from the version last read, one save at a time.
 *
 * The plan joins the sealed offline cache as an optional read (ruling 1): only this page needs it,
 * so `startQuietReads` fetches it once Home's reads have succeeded, and a phone without it still
 * restores the other reads; offline without it, only the Retirement page shows `Offline`.
 *
 * Offline (11 December 2026) a save is kept on the phone and sent when Flump answers again
 * (`outbox.ts`): the server takes `If-Match` on the PUT, so a plan changed elsewhere meanwhile is
 * refused (412) and merged field by field. A plan never saved has no version, and the server then
 * writes the fields sent with no check (its first save, as online): only the fields changed here
 * are kept, so it can overwrite only those.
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
import { cannotReach, fieldValues, RETIREMENT_PLAN_ROW, sameValue, valuesReplaced } from "./outbox";
import type { Outbox } from "./outbox";
import { useOutboxContext } from "./OutboxProvider";
import { ifMatchFor } from "./profile";
import { queryKeys } from "./queryKeys";
import { readSavedPlansQuietly } from "./savedPlans";
import { readSplitCostsQuietly } from "./splitCosts";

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
export function useRetirementPlan({ enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi();
  return useQuery({ ...planQuery(api), enabled });
}

/**
 * `PUT /retirement-plan`: parses with the strict `UpsertRetirementPlanRequest` before sending
 * (ruling 7: a contract-refused body never reaches the wire), attaches `If-Match` when a saved
 * version exists (never on a first save), and strips `userId` and unknown fields from the answer.
 */
export async function putRetirementPlan(
  api: ApiClient | null,
  body: UpsertRetirementPlanRequest,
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
 * kept (kept on the phone and shown, to send when Flump answers: offline, or Flump could not be
 * reached), unchanged (nothing typed to keep, so nothing kept or sent), conflict (changed somewhere
 * else: nothing saved, the plan read again) or failed (nothing changed, including when the strict
 * contract refuses the body before sending or when re-reading the plan after a 412 fails).
 */
type SaveRetirementPlanResult = "saved" | "kept" | "unchanged" | "conflict" | "failed";
export type SaveRetirementPlan = (
  body: RetirementPlanSaveBody,
  updatedAt: string | null | undefined,
) => Promise<SaveRetirementPlanResult>;

const isConflict = (error: unknown) => error instanceof BackendError && error.status === 412;

/**
 * Keeps a plan save on the phone (11 December 2026) to send when Flump answers. The form sends
 * every field; only those that differ from the plan as this phone has it are kept, since a field
 * the person left alone and someone changed elsewhere must not be sent back over that change, nor
 * read as a clash. Nothing changed: nothing to send.
 */
async function keepPlanChange(
  outbox: Outbox,
  queryClient: QueryClient,
  body: RetirementPlanSaveBody,
  updatedAt: string | null | undefined,
): Promise<SaveRetirementPlanResult> {
  const parsed = UpsertRetirementPlanRequest.safeParse(body);
  if (!parsed.success) {
    return "failed";
  }
  const held = fieldValues(queryClient.getQueryData<AppRetirementPlan>(queryKeys.retirementPlan()));
  const changed = Object.fromEntries(
    Object.entries(fieldValues(parsed.data) ?? {}).filter(
      ([field, value]) => !sameValue(value, held?.[field]),
    ),
  );
  if (Object.keys(changed).length === 0) {
    // Nothing new to keep; the plan shown is still on this phone only while an earlier change waits.
    return outbox.waitsFor(RETIREMENT_PLAN_ROW) ? "kept" : "unchanged";
  }
  try {
    await outbox.update({
      kind: "retirementPlan.update",
      target: RETIREMENT_PLAN_ROW,
      body: changed,
      base: valuesReplaced(held, changed),
      version: updatedAt ?? null,
    });
    return "kept";
  } catch {
    return "failed";
  }
}

/**
 * Saves the retirement plan, one save at a time and in order, sending the `updatedAt` version the
 * form was seeded from. After a 412 conflict it reads the plan again (returning `"failed"` if that
 * read fails) and drops any already-queued save as `"conflict"` without sending.
 */
export function useSaveRetirementPlan(): SaveRetirementPlan {
  const api = useApi();
  const queryClient = useQueryClient();
  const outbox = useOutboxContext();
  const later = outbox?.offline ? outbox.outbox : null;
  const queue = useRef<Promise<unknown>>(Promise.resolve());
  const pending = useRef(0);
  const dropQueued = useRef(false);
  return useCallback(
    (body: RetirementPlanSaveBody, updatedAt: string | null | undefined) => {
      const key = queryKeys.retirementPlan();
      pending.current += 1;
      const run = async (): Promise<SaveRetirementPlanResult> => {
        if (dropQueued.current) {
          return "conflict";
        }
        // Offline, or with a change to the plan still waiting: kept on the phone and sent in turn.
        const waiting =
          later ?? (outbox?.outbox.waitsFor(RETIREMENT_PLAN_ROW) ? outbox.outbox : null);
        if (waiting) {
          const result = await keepPlanChange(waiting, queryClient, body, updatedAt);
          if (!later) {
            void waiting.flush();
          }
          return result;
        }
        try {
          const saved = await putRetirementPlan(api, body, updatedAt);
          queryClient.setQueryData<AppRetirementPlan>(key, AppRetirementPlan.parse(saved));
          await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
          return "saved";
        } catch (error) {
          // Flump could not be reached (the network may be up): kept with the version sent, so a
          // save whose answer was lost merges as already there.
          if (outbox && cannotReach(error)) {
            return keepPlanChange(outbox.outbox, queryClient, body, updatedAt);
          }
          if (!isConflict(error)) {
            return "failed";
          }
          dropQueued.current = true;
          try {
            await queryClient.fetchQuery({ ...planQuery(api), staleTime: 0, retry: false });
          } catch {
            return "failed";
          }
          return "conflict";
        }
      };
      const finish = () => {
        pending.current -= 1;
        if (pending.current === 0) {
          dropQueued.current = false;
        }
      };
      const result = queue.current.then(run, run).finally(finish);
      queue.current = result.catch(() => undefined);
      return result;
    },
    [api, later, outbox, queryClient],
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
 * The shell's quiet reads, for the optional reads only their own pages start: the plan (ruling 1),
 * and the Split costs groups last used. Each time one of Home's reads succeeds while `canRead()`
 * (signed in; it says nothing of the connection, but a read just succeeded) and all five hold an
 * answer, they are fetched unless a fresh one is already held (the query's `staleTime`), so the
 * sealed copy keeps pace with the rest. A failure shows nowhere: each page reads its own again.
 * Returns the way to stop.
 */
export function startQuietReads(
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
    void readSplitCostsQuietly(queryClient, api());
    void readSavedPlansQuietly(queryClient, api());
  });
}
