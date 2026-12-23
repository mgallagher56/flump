/**
 * Agreeing the terms in the app: `GET /v1/user-profile/terms-acceptance` for the versions to read,
 * then `POST` with those two versions, as web's terms page. Both are open to a person who has not
 * agreed yet, when every other route answers 403 `terms_not_accepted`.
 */
import type { ApiClient } from "@flump/api-client";
import { BackendError } from "@flump/api-client";
import { AcceptTermsResponse, LegalDocumentStatus, TermsStatusResponse } from "@flump/api-contract";

/**
 * The contract's answers read loosely: this screen stands in front of the whole app, so a field a
 * newer backend adds must never keep anyone from agreeing.
 */
const TermsStatusAnswer = TermsStatusResponse.extend({
  terms: LegalDocumentStatus.loose(),
  privacyNotice: LegalDocumentStatus.loose(),
}).loose();
const AcceptTermsAnswer = AcceptTermsResponse.loose();

export async function fetchTermsStatus(
  api: ApiClient,
  signal?: AbortSignal,
): Promise<TermsStatusResponse> {
  return api.request("/user-profile/terms-acceptance", { schema: TermsStatusAnswer, signal });
}

/** `changed`: a newer version came out while the person read, so nothing was recorded. */
export type AcceptTermsOutcome = "accepted" | "changed" | "failed";

/** Records the agreement to exactly the versions the person was shown. */
export async function acceptTerms(
  api: ApiClient,
  shown: TermsStatusResponse,
): Promise<AcceptTermsOutcome> {
  try {
    await api.request("/user-profile/terms-acceptance", {
      method: "POST",
      body: {
        termsVersion: shown.terms.version,
        privacyNoticeVersion: shown.privacyNotice.version,
      },
      schema: AcceptTermsAnswer,
    });
    return "accepted";
  } catch (error) {
    return error instanceof BackendError && error.status === 409 ? "changed" : "failed";
  }
}
