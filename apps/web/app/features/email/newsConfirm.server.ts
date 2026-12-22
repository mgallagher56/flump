import { BackendError, callBackend } from "@flump/api-client";
import { ConfirmNewsEmailsRequest } from "@flump/api-contract";
import type { ErrorCode } from "@flump/api-contract";
import { apiConfig } from "~/config.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { signedClientIpHeaders } from "~/services/client-ip.server";

/** What the confirm page shows after its button. */
export type NewsConfirmOutcome = "done" | "invalid" | "failed";

const LINK_INVALID: ErrorCode = "link_invalid";

/** The confirm link's token, or null when there is none the backend would take. */
export function newsConfirmToken(value: FormDataEntryValue | null): string | null {
  const parsed = ConfirmNewsEmailsRequest.safeParse({ token: value });
  return parsed.success ? parsed.data.token : null;
}

/**
 * Posts the token to the backend's public confirm, with no session: the person may have no account.
 * The token holds their address, sealed, and is never logged.
 */
export async function confirmNews(request: Request, token: string): Promise<NewsConfirmOutcome> {
  try {
    await callBackend(
      {
        baseUrl: apiConfig.apiBaseUrl,
        fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
        headers: () => withRequestIdHeader(signedClientIpHeaders(request)),
      },
      "/news-emails/confirm",
      {
        method: "POST",
        body: { token },
        idempotencyKey: false,
        schema: null,
        allowEmpty: true,
        timeoutMs: 15_000,
      },
    );
    return "done";
  } catch (error) {
    return error instanceof BackendError && error.code === LINK_INVALID ? "invalid" : "failed";
  }
}
