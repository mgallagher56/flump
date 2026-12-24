import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
/**
 * The pay history (`/user-profile/pay-history`), as web's Income page has it. Online only: not in
 * the offline cache, and a change is never held for later. Each write answers with the list as it
 * now stands.
 */
import { etagFor, PayHistoryListResponse } from "@flump/api-contract";
import type {
  CreatePayHistoryRequest,
  PayHistoryEntryDto,
  UpdatePayHistoryRequest,
} from "@flump/api-contract";
import { PAY_HISTORY_FORM } from "@flump/copy/payHistory";
import { keepPreviousData, useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

/** Refused because the history had moved on, so what is on screen is out of date. */
export class PayHistoryMovedOnError extends Error {}

type PayHistoryList = ReturnType<typeof PayHistoryListResponse.parse>;

const ENDPOINT = "/user-profile/pay-history";
/** Gone, against the rules as they now stand, or changed since it was read. */
const MOVED_ON: ReadonlySet<number> = new Set([404, 409, 412]);

const statusOf = (error: unknown) => (error instanceof BackendError ? (error.status ?? 0) : 0);

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("Not signed in");
  }
  return api;
}

/**
 * The saved changes of pay, oldest first. `profileVersion` is the profile's `updatedAt`: a save of
 * the profile may add to the history, so each version has its own read.
 */
export function usePayHistory(profileVersion: string | null, enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.payHistory(profileVersion),
    queryFn: ({ signal }) =>
      need(api).request(ENDPOINT, { schema: PayHistoryListResponse, signal }),
    enabled,
    placeholderData: keepPreviousData,
  });
}

export interface PayHistoryChanges {
  add: (body: CreatePayHistoryRequest) => Promise<void>;
  /** The row as last read: its version stops a change made elsewhere being written over. */
  change: (
    row: Pick<PayHistoryEntryDto, "id" | "updatedAt">,
    body: UpdatePayHistoryRequest,
  ) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

/** Adds, changes and removes past pay. Each throws what to tell the person when it was not saved. */
export function usePayHistoryChanges(profileVersion: string | null): PayHistoryChanges {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMemo(() => {
    const key = queryKeys.payHistory(profileVersion);
    // The profile says whether the history has a line, and its pay may have changed elsewhere since.
    const rereadProfile = () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
    };
    const run = async (write: () => Promise<PayHistoryList>, failed: string) => {
      try {
        queryClient.setQueryData(key, await write());
        rereadProfile();
      } catch (error) {
        rereadProfile();
        await queryClient.invalidateQueries({ queryKey: key }).catch(() => undefined);
        throw MOVED_ON.has(statusOf(error))
          ? new PayHistoryMovedOnError(PAY_HISTORY_FORM.changedElsewhere, { cause: error })
          : new Error(failed, { cause: error });
      }
    };
    const pathOf = (id: string) => `${ENDPOINT}/${encodeURIComponent(id)}`;
    const schema = PayHistoryListResponse;
    return {
      add: (body) =>
        run(
          () => need(api).request(ENDPOINT, { method: "POST", schema, body }),
          PAY_HISTORY_FORM.saveFailed,
        ),
      change: ({ id, updatedAt }, body) =>
        run(
          () =>
            need(api).request(pathOf(id), {
              method: "PATCH",
              schema,
              body,
              ifMatch: etagFor(updatedAt),
            }),
          PAY_HISTORY_FORM.saveFailed,
        ),
      remove: (id) =>
        run(
          () =>
            need(api)
              .request(pathOf(id), { method: "DELETE", schema })
              .catch((error: unknown) => {
                // Gone already (removed on another device) is the outcome asked for.
                if (statusOf(error) === 404) {
                  return need(api).request(ENDPOINT, { schema });
                }
                throw error;
              }),
          PAY_HISTORY_FORM.removeFailed,
        ),
    };
  }, [api, profileVersion, queryClient]);
}
