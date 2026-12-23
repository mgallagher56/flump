export const BACKEND_ERROR_KINDS = [
  "unauthorised",
  "forbidden",
  "not-found",
  "rate-limited",
  "client",
  "server",
  "unavailable",
  "bad-response",
] as const;

export type BackendErrorKind = (typeof BACKEND_ERROR_KINDS)[number];

/**
 * The one error type for every backend call (web server, web browser and mobile). Its `message`
 * never contains a token, base URL or response body.
 */
export class BackendError extends Error {
  readonly kind: BackendErrorKind;
  readonly status?: number;
  readonly endpoint: string;
  /** Server-supplied message for browser callers (e.g. weak password). Never part of `message`. */
  detail?: string;
  /** The stable `code` from the BE-09 error envelope, for example `precondition_failed`. */
  code?: string;
  /** The request id to quote in a report: the envelope's, else `x-request-id`, else the one sent. */
  requestId?: string;
  /** For `bad-response` from a schema mismatch: the dotted paths that failed. Never values. */
  issuePaths?: Array<string>;

  constructor(kind: BackendErrorKind, endpoint: string, status?: number, options?: ErrorOptions) {
    super(`Backend request to ${endpoint} failed: ${kind}${status ? ` (${status})` : ""}`, options);
    this.name = "BackendError";
    this.kind = kind;
    this.status = status;
    this.endpoint = endpoint;
  }
}

/**
 * Why a save was refused, for a caller that sends one again. `keyUsed`: its Idempotency-Key was
 * used by a different request, so that one landed and this one wrote nothing. `invalid`: the
 * contract refused the body, here or at the backend. `changed`: a row changed, or went, since it was
 * read.
 */
export function saveRefusalOf(error: unknown): "keyUsed" | "invalid" | "changed" | undefined {
  if (!(error instanceof BackendError)) {
    return error instanceof Error && error.name === "ZodError" ? "invalid" : undefined;
  }
  if (error.status === 422 && error.code === "idempotency_key_reused") {
    return "keyUsed";
  }
  if (error.status === 400) {
    return "invalid";
  }
  const gone = error.status === 404 && !isAreaClosed(error);
  return error.status === 412 || gone ? "changed" : undefined;
}

/**
 * Whether a failed save was refused outright, so it wrote nothing: the backend's own 4xx answer, or
 * a body the contract refused before it was sent. Not so for a 409, which a save still running with
 * the same key gets, nor for no answer, a 5xx or one that does not read: those may have saved.
 */
export function savedNothing(error: unknown): boolean {
  if (!(error instanceof BackendError)) {
    return error instanceof Error && error.name === "ZodError";
  }
  const { status = 0 } = error;
  return status >= 400 && status < 500 && status !== 408 && status !== 409;
}

/** The error code the backend answers with (404) for a route whose rollout area is closed. */
export const FEATURE_DISABLED_CODE = "feature_disabled";

/**
 * Whether a call was refused because its area of Flump is not open to this person yet (rollout
 * flags), not because the row or route is missing. The status is 404 either way, so a caller that
 * reads 404 as "gone" checks this first: the row is still there and the change can wait.
 */
export function isAreaClosed(error: unknown): boolean {
  return (
    error instanceof BackendError && error.status === 404 && error.code === FEATURE_DISABLED_CODE
  );
}

export function kindFromStatus(status: number): BackendErrorKind {
  if (status === 401) {
    return "unauthorised";
  }
  if (status === 403) {
    return "forbidden";
  }
  if (status === 404) {
    return "not-found";
  }
  if (status === 429) {
    return "rate-limited";
  }
  if (status >= 500) {
    return "server";
  }
  return "client";
}
