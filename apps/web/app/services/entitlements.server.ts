import { EntitlementsResponse } from "@flump/api-contract";
import { backendFetch } from "./backend-client.server";

/** GET /me/entitlements: whether the caller has Flump Plus, until when and from where. */
export function readEntitlements(
  accessToken: string,
  signal?: AbortSignal,
): Promise<EntitlementsResponse> {
  return backendFetch("/me/entitlements", { accessToken, signal, schema: EntitlementsResponse });
}
