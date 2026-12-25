import { callBackend } from "@flump/api-client";
import { PublicFeatureListResponse } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { apiConfig } from "~/config.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { withClientIpHeaders } from "~/services/client-ip.server";

const TIMEOUT_MS = 3000;

/** The areas on for everyone, read with no sign-in. Throws when they cannot be read. */
export async function readPublicFeatures(signal?: AbortSignal): Promise<ReadonlyArray<FeatureKey>> {
  const { data } = await callBackend(
    {
      baseUrl: apiConfig.apiBaseUrl,
      fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
      headers: () => withClientIpHeaders(withRequestIdHeader({})),
    },
    "/features/public",
    { schema: PublicFeatureListResponse, signal, timeoutMs: TIMEOUT_MS },
  );
  return data.features;
}

/** The areas on for everyone, or null ("not known") when they cannot be read. */
export async function loadPublicFeatures(
  signal?: AbortSignal,
): Promise<ReadonlyArray<FeatureKey> | null> {
  try {
    return await readPublicFeatures(signal);
  } catch {
    return null;
  }
}
