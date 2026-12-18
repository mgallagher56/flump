import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
/**
 * The hours log for hourly pay (`/user-profile/pay-hours`), as web's Pay page has it. Online only:
 * not in the offline cache, and a change is never held for later. Each add or remove answers with
 * the list as it now stands, and the server has saved the salary the hours set, so the cached
 * profile is read again.
 */
import { PayHoursChangeResponse, PayHoursListResponse } from "@flump/api-contract";
import type { CreatePayHoursRequest } from "@flump/api-contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

export type PayHoursList = ReturnType<typeof PayHoursListResponse.parse>;

const ENDPOINT = "/user-profile/pay-hours";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("Not signed in");
  }
  return api;
}

/** The server refused an add because its dates overlap a stretch already logged (409). */
export const isHoursOverlap = (error: unknown): boolean =>
  error instanceof BackendError && error.status === 409;

/** The logged stretches, newest first, and the average the pay figures use. */
export function usePayHoursList(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.payHours(),
    queryFn: ({ signal }) => need(api).request(ENDPOINT, { schema: PayHoursListResponse, signal }),
    enabled,
  });
}

/** Adds and removes stretches; each answer replaces the list and the profile is read again. */
export function usePayHoursChanges() {
  const api = useApi();
  const queryClient = useQueryClient();
  const settle = (list: PayHoursList) => {
    queryClient.setQueryData(queryKeys.payHours(), list);
    void queryClient.invalidateQueries({ queryKey: queryKeys.userProfile() });
  };
  const add = useMutation({
    mutationFn: (body: CreatePayHoursRequest) =>
      need(api).request(ENDPOINT, { method: "POST", schema: PayHoursChangeResponse, body }),
    onSuccess: settle,
  });
  const remove = useMutation({
    mutationFn: async (id: string) => {
      try {
        return await need(api).request(`${ENDPOINT}/${encodeURIComponent(id)}`, {
          method: "DELETE",
          schema: PayHoursChangeResponse,
        });
      } catch (error) {
        // A 404 means the stretch is gone already (removed on another device): that is the
        // outcome asked for, so the list as it now stands is the answer (web does the same).
        if (error instanceof BackendError && error.status === 404) {
          return need(api).request(ENDPOINT, { schema: PayHoursListResponse });
        }
        throw error;
      }
    },
    onSuccess: settle,
    // Any other failure: read the log again, so the screen shows what the server holds.
    onError: () => void queryClient.invalidateQueries({ queryKey: queryKeys.payHours() }),
  });
  return { add, remove };
}
