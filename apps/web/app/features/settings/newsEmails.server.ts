import { NewsEmailsResponse } from "@flump/api-contract";
import type { ErrorCode, UpdateNewsEmailsRequest } from "@flump/api-contract";
import { data } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { NEWS_EMAILS_INTENT } from "./newsEmails";
import type { NewsEmailsActionData } from "./newsEmails";

const EMAIL_UNVERIFIED: ErrorCode = "email_unverified";

/**
 * GET /news-emails: whether the person can join and whether they have. Any failure (an older
 * backend answers 404) gives null, so no switch shows.
 */
export function readNewsEmails(
  accessToken: string,
  signal?: AbortSignal,
): Promise<NewsEmailsResponse | null> {
  return backendFetch("/news-emails", { accessToken, signal, schema: NewsEmailsResponse }).catch(
    (): null => null,
  );
}

/**
 * `version` is the one the page showed, sent back by its form: a page left open over a change of
 * wording is then refused, not recorded as agreeing to words the person never saw.
 */
const joinFrom = (
  source: UpdateNewsEmailsRequest["source"],
  version: FormDataEntryValue | null,
): UpdateNewsEmailsRequest => ({
  subscribed: true,
  consentVersion: typeof version === "string" ? version : "",
  source,
});

/**
 * Settings action handler for `intent=news-emails`: joins (with the version of the consent wording
 * the switch shows) or leaves via `PUT /news-emails`.
 */
export async function newsEmailsAction(accessToken: string, form: FormData) {
  const raw = form.get("subscribed");
  if (raw !== "true" && raw !== "false") {
    return data<NewsEmailsActionData>(
      { intent: NEWS_EMAILS_INTENT, ok: false, reason: "failed" },
      { status: 400 },
    );
  }
  try {
    const news = await backendFetch("/news-emails", {
      accessToken,
      method: "PUT",
      body:
        raw === "true" ? joinFrom("settings", form.get("consentVersion")) : { subscribed: false },
      schema: NewsEmailsResponse,
    });
    return data<NewsEmailsActionData>({ intent: NEWS_EMAILS_INTENT, ok: true, news });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      throwRouteError(error);
    }
    const reason = error.code === EMAIL_UNVERIFIED ? "unverified" : "failed";
    return data<NewsEmailsActionData>(
      { intent: NEWS_EMAILS_INTENT, ok: false, reason },
      { status: error.status ?? 502 },
    );
  }
}

/**
 * The box ticked at sign-up. Never throws: agreeing to the terms has already been saved, and a
 * choice about news must not hold the person up. Settings then shows the switch still off.
 */
export async function joinNewsAtSignUp(
  accessToken: string,
  consentVersion: FormDataEntryValue | null,
  signal?: AbortSignal,
): Promise<void> {
  await backendFetch("/news-emails", {
    accessToken,
    method: "PUT",
    body: joinFrom("sign_up", consentVersion),
    schema: NewsEmailsResponse,
    signal,
  }).catch((): null => null);
}
