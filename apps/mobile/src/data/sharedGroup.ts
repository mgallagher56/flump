/**
 * A Group expenses group opened by its share link, by somebody who may have no account.
 *
 * Reads: `POST /split-links/open`, public and to look at only. The secret goes in the body, so it is
 * in no address, and it is in no query key either (`device/splitLink.ts` holds it). The group is
 * dropped from memory as its page closes and is never in the offline cache. With nobody signed in,
 * `GET /features/public` says what the page may offer.
 *
 * Writes: only `POST /split-links/join`, for somebody signed in.
 */
import { BackendError } from "@flump/api-client";
import type { ApiClient } from "@flump/api-client";
import {
  JoinSplitGroupRequest,
  JoinSplitGroupResponse,
  PublicFeatureListResponse,
  SharedSplitGroupResponse,
} from "@flump/api-contract";
import { joinRefusedLine, SPLIT_PHONE } from "@flump/copy/splitCosts";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useSyncExternalStore } from "react";
import { AppState } from "react-native";
import type { SplitLink, SplitLinkState, SplitLinkStore } from "../device/splitLink";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

const { people, costs, payments } = SharedSplitGroupResponse.shape;
/** Unknown fields are dropped, so a newer backend never breaks an older app. */
const Group = SharedSplitGroupResponse.extend({
  people: people.element.strip().array(),
  costs: costs.element
    .extend({ parts: costs.element.shape.parts.element.strip().array() })
    .strip()
    .array(),
  payments: payments.element.strip().array(),
}).strip();

function need(api: ApiClient | null): ApiClient {
  if (!api) {
    throw new Error("No API client");
  }
  return api;
}

/** The link held on this phone, unless it is more than a week old: looked at again on each return. */
export function useSplitLink(store: SplitLinkStore): SplitLinkState {
  useEffect(() => {
    void store.sweep();
    const returns = AppState.addEventListener("change", (next) => {
      if (next === "active") {
        void store.sweep();
      }
    });
    return () => returns.remove();
  }, [store]);
  return useSyncExternalStore(store.subscribe, store.getState);
}

/** The group a link shows. Once the server says the link does not work, the phone forgets it. */
export function useSharedGroup(link: SplitLink | null, store: SplitLinkStore) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.sharedGroup(link?.openedAt ?? 0),
    enabled: link !== null,
    gcTime: 0,
    queryFn: async ({ signal }): Promise<SharedSplitGroupResponse> => {
      if (!link) {
        throw new Error("No link");
      }
      try {
        return await need(api).requestPublic("/split-links/open", {
          method: "POST",
          body: { token: link.token },
          idempotencyKey: false,
          schema: Group,
          signal,
        });
      } catch (error) {
        if (error instanceof BackendError && error.status === 404) {
          store.stopped(link);
        }
        throw error;
      }
    },
  });
}

/**
 * Whether Group expenses is open to everyone, so a new account would have it. Undefined until the
 * answer is in. One that cannot be read counts as closed, so the page promises the least, and is
 * never kept, so `refetch` or the next visit asks again.
 */
export function useGroupsOpenToAll(enabled: boolean): {
  groups: boolean | undefined;
  refetch: () => Promise<void>;
} {
  const api = useApi();
  const query = useQuery({
    queryKey: queryKeys.sharedGroupOffer(),
    enabled,
    queryFn: async ({ signal }) => {
      const open = await need(api).requestPublic("/features/public", {
        schema: PublicFeatureListResponse,
        signal,
      });
      return open.features.includes("splitCosts");
    },
  });
  return {
    groups: query.data ?? (query.isError ? false : undefined),
    refetch: async () => {
      await query.refetch();
    },
  };
}

export type JoinOutcome =
  | { status: "joined"; groupId: string }
  | { status: "refused"; line: string };

/** The answers web's page explains in place; any other is a save that did not go through. */
const REFUSALS: ReadonlySet<number> = new Set([404, 409, 429, 503]);

/**
 * Takes a person's place in the group. The caller then lets go of the link (`store.joined`). Sent again after a lost answer, it joins nobody twice.
 */
export function useJoinSharedGroup(): (link: SplitLink, personId: string) => Promise<JoinOutcome> {
  const api = useApi();
  const queryClient = useQueryClient();
  return useCallback(
    async (link, personId) => {
      try {
        const { groupId } = await need(api).request("/split-links/join", {
          method: "POST",
          body: JoinSplitGroupRequest.parse({ token: link.token, personId }),
          idempotencyKey: false,
          schema: JoinSplitGroupResponse.strip(),
        });
        // Joining also adds Group expenses to the pages the person has on.
        for (const queryKey of [
          queryKeys.splitGroups(),
          queryKeys.features(),
          queryKeys.userProfile(),
        ]) {
          queryClient.invalidateQueries({ queryKey }).catch(() => undefined);
        }
        return { status: "joined", groupId };
      } catch (error) {
        const known = error instanceof BackendError ? error : null;
        // The name or the link may have gone: the page shows the group as it is now.
        void queryClient.invalidateQueries({ queryKey: queryKeys.sharedGroup(link.openedAt) });
        return {
          status: "refused",
          line: REFUSALS.has(known?.status ?? 0)
            ? joinRefusedLine(known?.status, known?.code)
            : SPLIT_PHONE.saveFailed,
        };
      }
    },
    [api, queryClient],
  );
}
