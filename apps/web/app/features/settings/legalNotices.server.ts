import { LegalNoticeDocument, SendLegalNoticesResponse } from "@flump/api-contract";
import { data } from "react-router";
import { backendFetch } from "~/services/backend-client.server";
import { BackendError, isRecentLoginRequired, isTermsNotAccepted } from "~/services/backend-error";
import { throwRouteError } from "~/services/route-error.server";
import { LEGAL_NOTICES_INTENT } from "./legalNotices";
import type { LegalNoticesActionData, LegalNoticesError } from "./legalNotices";

/** A send batch takes up to about 15 seconds on the server (LEGAL_NOTICE_LIMITS). */
const LEGAL_NOTICES_TIMEOUT_MS = 30_000;

const errorFor = (error: BackendError): LegalNoticesError =>
  error.code === "mail_rejected"
    ? "mail_rejected"
    : error.status === 503
      ? "mail_not_configured"
      : error.status === 409
        ? "not_ready"
        : isRecentLoginRequired(error)
          ? "recent_login_required"
          : "failed";

/**
 * Settings action handler for `intent=legal-notices`: `dryRun=true` counts who is due the email
 * about the newest version of `document`; `dryRun=false` sends one batch. Admin only on the server
 * (POST /beta/admin/legal-notices answers 404 for anyone else). Never a server message.
 */
export async function legalNoticesAction(accessToken: string, form: FormData) {
  const document = LegalNoticeDocument.safeParse(form.get("document"));
  const dryRun = form.get("dryRun");
  if (!document.success || (dryRun !== "true" && dryRun !== "false")) {
    return data<LegalNoticesActionData>(
      { intent: LEGAL_NOTICES_INTENT, ok: false, error: "failed", document: null },
      { status: 400 },
    );
  }
  try {
    const result = await backendFetch("/beta/admin/legal-notices", {
      accessToken,
      method: "POST",
      body: { document: document.data, dryRun: dryRun === "true" },
      idempotencyKey: false,
      timeoutMs: LEGAL_NOTICES_TIMEOUT_MS,
      schema: SendLegalNoticesResponse,
    });
    return data<LegalNoticesActionData>({ intent: LEGAL_NOTICES_INTENT, ok: true, result });
  } catch (error) {
    if (!(error instanceof BackendError) || isTermsNotAccepted(error)) {
      throwRouteError(error);
    }
    return data<LegalNoticesActionData>(
      {
        intent: LEGAL_NOTICES_INTENT,
        ok: false,
        error: errorFor(error),
        document: document.data,
      },
      { status: error.status ?? 502 },
    );
  }
}
