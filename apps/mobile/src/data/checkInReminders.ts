import type { ApiClient } from "@flump/api-client";
/**
 * The monthly check-in reminder email (E30 PR3, `/check-in-reminders`), as web's Settings has it.
 * Online only: not in the offline cache, and a change is never held for later. `available` is false
 * while Flump cannot send them, and then Preferences shows no switch. Turning it on sends the
 * consent wording's version, so the server records what was agreed to.
 */
import { CHECK_IN_REMINDER_CONSENT, CheckInRemindersResponse } from "@flump/api-contract";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

const ENDPOINT = "/check-in-reminders";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("Not signed in");
  }
  return api;
}

/** Whether Flump can send the emails, and whether this account asked for them. */
export function useCheckInReminders(enabled: boolean) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.checkInReminders(),
    queryFn: ({ signal }) =>
      need(api).request(ENDPOINT, { schema: CheckInRemindersResponse, signal }),
    enabled,
  });
}

/** Turns the emails on or off; the answer replaces the cached choice. */
export function useSetCheckInReminders() {
  const api = useApi();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (optedIn: boolean) =>
      need(api).request(ENDPOINT, {
        method: "PUT",
        schema: CheckInRemindersResponse,
        body: optedIn
          ? { optedIn: true, consentVersion: CHECK_IN_REMINDER_CONSENT.version }
          : { optedIn: false },
      }),
    onSuccess: (answer) => queryClient.setQueryData(queryKeys.checkInReminders(), answer),
    // A failure (the server stopped sending them, or the wording changed): read the choice again.
    onError: () => void queryClient.invalidateQueries({ queryKey: queryKeys.checkInReminders() }),
  });
}
