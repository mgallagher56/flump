/**
 * The caller's Flump Plus status: `GET /v1/me/entitlements`, the one source of truth whichever way
 * Plus was bought (web Stripe, App Store, Google Play or a manual grant). Cached under
 * `queryKeys.entitlements`.
 */
import type { ApiClient } from "@flump/api-client";
import { EntitlementsResponse } from "@flump/api-contract";

export async function fetchEntitlements(
  api: ApiClient | null,
  signal?: AbortSignal,
): Promise<EntitlementsResponse> {
  if (!api) {
    throw new Error("No API client");
  }
  return api.request("/me/entitlements", { schema: EntitlementsResponse, signal });
}
