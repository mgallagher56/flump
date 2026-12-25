/**
 * What went wrong with a `/v1` call, in the few kinds a screen acts on. Screens never look inside a
 * `BackendError` themselves (O5 seam 2).
 *
 * `termsNotAccepted` (PR #939): the backend answers every authenticated route with 403
 * `terms_not_accepted` until the person agrees to the terms in force. The account check turns it
 * into the session's `termsRequired` state; a screen whose read gets it mid-session shows the same
 * screen (`TermsRequired`), where the person agrees.
 */
import { BackendError } from "@flump/api-client";
import type { ErrorCode } from "@flump/api-contract";

export type ApiProblem =
  | "termsNotAccepted"
  | "unauthorised"
  | "unavailable"
  /**
   * The server answered, but not in a shape this version of the app understands (`bad-response`):
   * the app and the backend are out of step (version skew), not offline.
   */
  | "outOfStep"
  | "other";

export const TERMS_NOT_ACCEPTED_CODE = "terms_not_accepted";

export function classifyApiError(error: unknown): ApiProblem {
  if (!(error instanceof BackendError)) {
    return "other";
  }
  if (error.kind === "forbidden" && error.code === TERMS_NOT_ACCEPTED_CODE) {
    return "termsNotAccepted";
  }
  if (error.kind === "unauthorised") {
    return "unauthorised";
  }
  if (error.kind === "unavailable" || error.kind === "server") {
    return "unavailable";
  }
  if (error.kind === "bad-response") {
    return "outOfStep";
  }
  return "other";
}

const EMAIL_UNVERIFIED: ErrorCode = "email_unverified";

/** Whether a change was refused because the sign-in email address has not been verified yet. */
export function isEmailUnverified(error: unknown): boolean {
  return error instanceof BackendError && error.code === EMAIL_UNVERIFIED;
}

const PLUS_REQUIRED = "plus_required";
const PLAN_LIMIT_REACHED = "plan_limit_reached";

/** Web's `isPlusRefusal`: a 403 for a Flump Plus feature or a free-plan limit. */
export const isPlusRefusal = (error: unknown) =>
  error instanceof BackendError &&
  error.status === 403 &&
  (error.code === PLUS_REQUIRED || error.code === PLAN_LIMIT_REACHED);
