import type { LegalNoticeDocument, SendLegalNoticesResponse } from "@flump/api-contract";

/** Settings route action intent for the admin-only legal change emails. */
export const LEGAL_NOTICES_INTENT = "legal-notices" as const;

/**
 * Why a check or send gave no answer: email is off on the server (503), the version cannot be
 * sent yet or a send is running (409), the email service refused the send itself (502
 * `mail_rejected`: a bad key or a domain not verified), or anything else.
 */
export type LegalNoticesError =
  | "mail_not_configured"
  | "not_ready"
  | "mail_rejected"
  | "recent_login_required"
  | "failed";

export type LegalNoticesActionData =
  | { intent: typeof LEGAL_NOTICES_INTENT; ok: true; result: SendLegalNoticesResponse }
  | {
      intent: typeof LEGAL_NOTICES_INTENT;
      ok: false;
      error: LegalNoticesError;
      document: LegalNoticeDocument | null;
    };
