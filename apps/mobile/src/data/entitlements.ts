/**
 * The caller's Flump Plus status: `GET /v1/me/entitlements`, the one source of truth whichever way
 * Plus was bought (web Stripe, App Store, Google Play or a manual grant). Cached under
 * `queryKeys.entitlements`. Read online only (not in the sealed offline cache): Settings' "Your
 * plan" reads it with `useEntitlements`, and a purchase refreshes it.
 */
import type { ApiClient } from "@flump/api-client";
import { EntitlementsResponse } from "@flump/api-contract";
import { useQuery } from "@tanstack/react-query";
import { useApi } from "./ApiProvider";
import { queryKeys } from "./queryKeys";

export async function fetchEntitlements(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<EntitlementsResponse> {
  if (!api) {
    throw new Error("No API client");
  }
  return api.request("/me/entitlements", { schema: EntitlementsResponse, signal });
}

/** The account's plan. `enabled: false` (offline, or Plus closed) sends nothing. */
export function useEntitlements({ enabled = true }: { enabled?: boolean } = {}) {
  const api = useApi();
  return useQuery({
    queryKey: queryKeys.entitlements(),
    queryFn: ({ signal }) => fetchEntitlements(api, signal),
    enabled,
  });
}
