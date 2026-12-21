import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
/**
 * The work timer (`/work-timer`), as web's Work log page has it: one running timer, held on
 * Flump's server, so it keeps running when the app closes and shows on every device. Online only:
 * not in the offline cache, and a start or stop is never held for later. A stop saves the time to
 * the work log, so the list is read again.
 */
import {
  DiscardWorkTimerResponse,
  StopWorkTimerResponse,
  WorkTimerResponse,
} from "@flump/api-contract";
import type { StartWorkTimerRequest } from "@flump/api-contract";
import { WORK_TIMER_COPY, workTimerSavedLine } from "@flump/finance-engine/invoicing";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

const ENDPOINT = "/work-timer";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("Not signed in");
  }
  return api;
}

/** The running timer, or null. */
export function useWorkTimer(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.workTimer(),
    queryFn: ({ signal }) => need(api).request(ENDPOINT, { schema: WorkTimerResponse, signal }),
    enabled,
  });
}

/**
 * The line for a write the server refused because the timer changed elsewhere: a stop or discard
 * of a timer already gone (404), or a start while one runs (409). Null for anything else.
 */
export function workTimerRefusal(
  kind: "start" | "stop" | "discard",
  error: unknown,
): string | null {
  if (!(error instanceof BackendError)) {
    return null;
  }
  if (kind !== "start" && error.status === 404) {
    return WORK_TIMER_COPY.alreadyStopped;
  }
  if (kind === "start" && error.status === 409) {
    return WORK_TIMER_COPY.alreadyRunning;
  }
  return null;
}

/**
 * Start, stop and discard. Each settles by reading the timer again (and, after a stop, the work
 * log), so the screen shows what the server holds whatever the answer was. A stop answers with
 * the "Saved 1.25 hours to ..." line.
 */
export function useWorkTimerChanges() {
  const api = useApi();
  const queryClient = useQueryClient();
  const reread = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: queryKeys.workTimer() }),
      queryClient.invalidateQueries({ queryKey: queryKeys.workLogs() }),
    ]).then(() => undefined);
  const start = useMutation({
    mutationFn: (body: StartWorkTimerRequest) =>
      need(api).request(ENDPOINT, { method: "POST", schema: WorkTimerResponse, body }),
    onSuccess: (answer) => queryClient.setQueryData(queryKeys.workTimer(), answer),
    onError: () => void reread(),
  });
  const stop = useMutation({
    // Each names the timer the screen showed, so a timer started since on another device is
    // never stopped or discarded by mistake (the server answers 404 instead).
    mutationFn: async (id: string) => {
      const answer = await need(api).request(`${ENDPOINT}/stop`, {
        method: "POST",
        schema: StopWorkTimerResponse,
        body: { id },
      });
      return workTimerSavedLine(answer.hoursAdded, answer.entry.description);
    },
    onSettled: () => void reread(),
  });
  const discard = useMutation({
    mutationFn: (id: string) =>
      need(api).request(`${ENDPOINT}/${encodeURIComponent(id)}`, {
        method: "DELETE",
        schema: DiscardWorkTimerResponse,
      }),
    onSettled: () => void reread(),
  });
  return { start, stop, discard };
}
