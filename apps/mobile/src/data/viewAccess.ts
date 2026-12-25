/**
 * Who the person lets look at their finances (view-only access, docs/legal/dpia-view-only-access.md),
 * and stopping it. Giving, changing and looking are on the website.
 *
 * Online only, and not in the sealed offline cache: it holds other people's email addresses.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import { ViewAccessDoneResponse, ViewAccessListResponse } from "@flump/api-contract";
import type { ViewAccessDto } from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/format";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** What the person has given: none when the backend has no such route yet (404), as on web. */
const readViewAccess = (
  api: ApiClient | null,
  signal: AbortSignal,
): Promise<ViewAccessListResponse> =>
  need(api)
    .request("/view-access", { schema: ViewAccessListResponse, signal })
    .catch((error: unknown) => {
      if (error instanceof BackendError && error.status === 404) {
        return { items: [], taxYears: [] };
      }
      throw error;
    });

export interface ViewAccessRead {
  /** The list as last read; undefined until it has been. */
  access: ViewAccessListResponse | undefined;
  /** The last read failed. It stays so while the list is being read again. */
  failed: boolean;
  /** How many reads have failed, so that one more can be told from the last. */
  failures: number;
  /** Being read. */
  reading: boolean;
  readAgain: () => void;
}

/** Everything the person has given, whether or not the area is open. */
export function useViewAccess({ enabled }: { enabled: boolean }): ViewAccessRead {
  const api = useApi();
  const { data, isError, errorUpdateCount, isFetching, refetch } = useQuery({
    queryKey: queryKeys.viewAccess(),
    queryFn: ({ signal }) => readViewAccess(api, signal),
    enabled,
  });
  return {
    access: data,
    // With no list held, a new read clears the query's error at once, but not its count.
    failed: data === undefined ? errorUpdateCount > 0 : isError,
    failures: errorUpdateCount,
    reading: isFetching,
    readAgain: () => void refetch(),
  };
}

/** The list once `stopped` has ended. A link nobody opened is not kept in it, as on the server. */
const withoutIt = (
  held: ViewAccessListResponse,
  stopped: ViewAccessDto,
  today: string,
): ViewAccessListResponse => ({
  ...held,
  items: held.items.flatMap((item): Array<ViewAccessDto> => {
    if (item.id !== stopped.id) {
      return [item];
    }
    return item.status === "waiting" ? [] : [{ ...item, status: "ended", endedOn: today }];
  }),
});

export interface StopViewAccess {
  send: (access: ViewAccessDto) => void;
  /** The access being stopped, or null. */
  running: ViewAccessDto["id"] | null;
  /** The access just stopped, as it was before. */
  stopped: ViewAccessDto | null;
  /** The access that could not be stopped, until the next press. */
  failed: ViewAccessDto["id"] | null;
}

/** Ends an access at once: no question, no recent sign-in, and it works while the area is off. */
export function useStopViewAccess(): StopViewAccess {
  const api = useApi();
  const queryClient = useQueryClient();
  const { mutate, variables, isPending, isSuccess, isError } = useMutation({
    mutationFn: ({ id }: ViewAccessDto) =>
      need(api).request(`/view-access/${encodeURIComponent(id)}/stop`, {
        method: "POST",
        body: {},
        schema: ViewAccessDoneResponse,
      }),
    // Changed here too, so the list is right even if the read that follows fails.
    onSuccess: (_done, access) =>
      queryClient.setQueryData<ViewAccessListResponse>(
        queryKeys.viewAccess(),
        (held) => held && withoutIt(held, access, getUkCalendarDate(new Date())),
      ),
    // Not waited for: a slow read must not hold back the word that access has stopped.
    onSettled: () => {
      void queryClient.invalidateQueries({ queryKey: queryKeys.viewAccess() });
    },
  });
  return {
    send: mutate,
    running: isPending && variables ? variables.id : null,
    stopped: isSuccess && variables ? variables : null,
    failed: isError && variables ? variables.id : null,
  };
}
