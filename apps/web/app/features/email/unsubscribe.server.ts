import { callBackend } from "@flump/api-client";
import { apiConfig } from "~/config.server";
import { withRequestIdHeader } from "~/security/request-id.server";
import { signedClientIpHeaders } from "~/services/client-ip.server";

/** The longest token the backend takes (UnsubscribeCheckInRemindersRequest). */
const MAX_TOKEN_LENGTH = 128;

/** What the unsubscribe page shows after a POST. */
export type UnsubscribeOutcome = "done" | "failed" | "no-token";

/**
 * The token a POST carries: the page's own form sends it as a field; the RFC 8058 one-click POST a
 * mail provider sends (`List-Unsubscribe=One-Click`) has it only in the URL, which is the one the
 * email's `List-Unsubscribe` header names. Null when neither holds a usable one.
 */
export function unsubscribeToken(url: URL, form: FormData): string | null {
  const field = form.get("token");
  const raw = typeof field === "string" && field !== "" ? field : url.searchParams.get("token");
  if (!raw || raw.length > MAX_TOKEN_LENGTH) {
    return null;
  }
  return raw;
}

/**
 * Posts the token to the backend's public unsubscribe, with no session (the page works signed
 * out and for a mail provider). The backend answers 204 whether or not the token matched. The
 * browser's signed address goes along, so the per-address ceiling counts this person, not the web
 * server. The token is never logged.
 */
export async function unsubscribeFromReminders(
  request: Request,
  token: string,
): Promise<UnsubscribeOutcome> {
  try {
    await callBackend(
      {
        baseUrl: apiConfig.apiBaseUrl,
        fetch: (input: RequestInfo | URL, init?: RequestInit) => fetch(input, init),
        headers: () => withRequestIdHeader(signedClientIpHeaders(request)),
      },
      "/check-in-reminders/unsubscribe",
      {
        method: "POST",
        body: { token },
        idempotencyKey: false,
        schema: null,
        allowEmpty: true,
        timeoutMs: 5000,
      },
    );
    return "done";
  } catch {
    return "failed";
  }
}
