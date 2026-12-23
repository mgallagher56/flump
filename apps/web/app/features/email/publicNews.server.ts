import { callBackend } from "@flump/api-client";
import type { TransportConfig } from "@flump/api-client";
import { PublicFeatureListResponse } from "@flump/api-contract";
import { apiConfig } from "~/config.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { signedClientIpHeaders } from "~/services/client-ip.server";

const transport = (request: Request): TransportConfig => ({
  baseUrl: apiConfig.apiBaseUrl,
  fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
  headers: () => withRequestIdHeader(signedClientIpHeaders(request)),
});

/**
 * Whether the news list is on for everyone, from the public list of areas: the person may have no
 * account. A list that cannot be read counts as closed.
 */
export const isNewsListOpen = (request: Request): Promise<boolean> =>
  callBackend(transport(request), "/features/public", {
    schema: PublicFeatureListResponse,
    signal: request.signal,
    timeoutMs: 5000,
  }).then(
    ({ data }) => data.features.includes("mailingList"),
    () => false,
  );

/**
 * Posts to one of the news list's public routes, with no session: the person may have no account.
 * Both bodies hold an address (the confirm token, sealed), so neither is ever logged.
 */
export async function postPublicNews(
  request: Request,
  path: "/news-emails/confirm" | "/news-emails/site-requests",
  body: Readonly<Record<string, string>>,
): Promise<void> {
  await callBackend(transport(request), path, {
    method: "POST",
    body,
    idempotencyKey: false,
    schema: null,
    allowEmpty: true,
    timeoutMs: 15_000,
  });
}
