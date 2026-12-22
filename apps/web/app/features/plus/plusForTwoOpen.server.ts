import { callBackend } from "@flump/api-client";
import { PublicFeatureListResponse } from "@flump/api-contract";
import { apiConfig } from "~/config.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { withClientIpHeaders } from "~/services/client-ip.server";
import { loadRootFeatures } from "~/services/root-features.server";
import { isFeatureOn } from "~/utils/rollout";

const PUBLIC_LIST_TIMEOUT_MS = 3000;

/** The areas on for everyone, read with no sign-in; none when they cannot be read. */
async function publicFeatures(signal?: AbortSignal) {
  try {
    const { data } = await callBackend(
      {
        baseUrl: apiConfig.apiBaseUrl,
        fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
        headers: () => withClientIpHeaders(withRequestIdHeader({})),
      },
      "/features/public",
      { schema: PublicFeatureListResponse, signal, timeoutMs: PUBLIC_LIST_TIMEOUT_MS },
    );
    return data.features;
  } catch {
    return [];
  }
}

/**
 * Whether the plan for two is open to whoever opens a link: to this person when signed in, else to
 * everyone. Not known counts as closed, so no cookie is set for a link nobody can use. While it is
 * open to testers only, a tester signs in before opening the link.
 */
export async function isPlusForTwoOpen(
  accessToken: string | null | undefined,
  signal?: AbortSignal,
): Promise<boolean> {
  const features = accessToken
    ? await loadRootFeatures(accessToken, signal)
    : await publicFeatures(signal);
  return features !== null && isFeatureOn(features, "plusForTwo");
}
