import { z } from "zod";

/**
 * Stable, lowercase snake_case error codes (BE-09, audit M-API2). Clients branch on `code`, never
 * on `message`. Adding a code is additive; renaming or removing one is a breaking change.
 */
export const ERROR_CODES = [
  "bad_request",
  "validation_failed",
  "invalid_json",
  "unauthorized",
  "forbidden",
  "not_found",
  "feature_disabled",
  "method_not_allowed",
  "conflict",
  "constraint_violation",
  "gone",
  "precondition_failed",
  "payload_too_large",
  "unsupported_media_type",
  "rate_limited",
  "internal_error",
  "service_unavailable",
  "mcp_disabled",
  "idempotency_key_reused",
  "terms_not_accepted",
  "terms_version_mismatch",
  "account_deletion_unavailable",
  "delete_confirmation_required",
  "business_details_confirmation_required",
  "invoice_status_confirmation_required",
  "invoice_income_confirmation_required",
  "import_conflict",
  "import_changed",
  "import_still_arriving",
  "receipt_too_large",
  "receipt_allowance_full",
  "receipt_upload_moved",
  "plus_required",
  "plan_limit_reached",
  "already_plus",
  "plus_confirming",
  "billing_unavailable",
  "no_billing_customer",
  "plan_change_unavailable",
  "not_paying_for_two",
  "second_person_already_joined",
  "already_on_plan_for_two",
  "ask_consent_required",
  "receipt_reading_consent_required",
  "reminders_unavailable",
  "consent_outdated",
  "news_unavailable",
  "email_unverified",
  "email_unchanged",
  "email_change_refused",
  "email_change_code_refused",
  "link_invalid",
  "ai_data_access_required",
  "pay_month_too_early",
  "connect_ai_unavailable",
  "client_not_allowed",
  "sign_in_expired",
  "already_in_business",
  "business_has_people",
] as const;
export type ErrorCode = (typeof ERROR_CODES)[number];

/** Free-plan usage limits enforced when Flump Plus is active for the caller. */
export const PLAN_LIMIT_KINDS = ["invoices_per_month", "receipts_per_tax_year"] as const;
export const PlanLimitKind = z.enum(PLAN_LIMIT_KINDS);
export type PlanLimitKind = z.infer<typeof PlanLimitKind>;

/** One request validation problem: where (dotted path, no values) and why. */
export const ErrorIssue = z.strictObject({
  /** Dotted path into the request, prefixed with the part: `body.balances.0.id`, `params.id`. */
  path: z.string(),
  /** The validator's issue code, for example `invalid_type` or `unrecognized_keys`. */
  code: z.string(),
  /** A short human-readable reason. Never contains the submitted value. */
  message: z.string(),
});
export type ErrorIssue = z.infer<typeof ErrorIssue>;

/** One staged change refused at commit (`import_conflict`): its ref and why, never a value. */
export const ErrorConflict = z.strictObject({
  ref: z.string().regex(/^[A-Za-z0-9_.-]{1,64}$/),
  code: z.string().regex(/^[a-z][a-z0-9_]*$/),
});
export type ErrorConflict = z.infer<typeof ErrorConflict>;

/**
 * The one error body every non-2xx JSON response carries (BE-09). `requestId` matches the
 * `x-request-id` response header, so a report can be traced in the logs. `issues` is present only
 * for `validation_failed`. Unknown codes may be added over time: clients treat an unknown `code`
 * like the generic one for its HTTP status.
 */
export const ErrorResponse = z.strictObject({
  code: z.string().regex(/^[a-z][a-z0-9_]*$/),
  message: z.string(),
  issues: z.array(ErrorIssue).optional(),
  /**
   * Present only for `import_conflict`: the staged rows that could not be saved, by the caller's
   * ref and a change code. Never a value or a title.
   */
  conflicts: z.array(ErrorConflict).optional(),
  /** Present only for `plan_limit_reached`: which free-plan allowance was reached. */
  limit: PlanLimitKind.optional(),
  requestId: z.string(),
});
export type ErrorResponse = z.infer<typeof ErrorResponse>;

/** The default code for an HTTP status, when the thrower did not name one. */
export const errorCodeForStatus = (status: number): ErrorCode => {
  switch (status) {
    // Every deliberate 400 in the backend is a field or rule check on the request.
    case 400:
      return "validation_failed";
    case 401:
      return "unauthorized";
    case 403:
      return "forbidden";
    case 404:
      return "not_found";
    case 405:
      return "method_not_allowed";
    case 409:
      return "conflict";
    case 410:
      return "gone";
    case 412:
      return "precondition_failed";
    case 413:
      return "payload_too_large";
    case 415:
      return "unsupported_media_type";
    case 422:
      return "validation_failed";
    case 429:
      return "rate_limited";
    case 503:
      return "service_unavailable";
    default:
      return status >= 500 ? "internal_error" : "bad_request";
  }
};
