import { BackendError } from "@flump/api-client";
import type { BackendErrorKind } from "@flump/api-client";
import type { FeatureKey } from "@flump/api-contract";
import type { ChromeRootData } from "~/hooks/useRootData";

/** The one BackendError class lives in `@flump/api-client` (audit L5); web re-exports it. */
export {
  BACKEND_ERROR_KINDS,
  BackendError,
  type BackendErrorKind,
  isAreaClosed,
  savedNothing,
  saveRefusalOf,
  kindFromStatus,
} from "@flump/api-client";

/** Serialisable payload thrown to route error boundaries. Never carries tokens, backend URLs or bodies. */
export interface RouteErrorPayload {
  kind: BackendErrorKind;
  endpoint?: string;
  /**
   * Not found only: the page belongs to this area, which is not open to the person yet (rollout
   * flags), so the page says it is coming soon rather than missing.
   */
  comingSoon?: FeatureKey;
  /** With `comingSoon`: the area works from UK rules and the person lives in another country. */
  ukOnly?: boolean;
  /**
   * With `comingSoon`: the root loader's data for the app chrome, as the refusal came before that
   * loader ran. The person's own details, so nothing may log or report a payload.
   */
  rootData?: ChromeRootData;
}

/**
 * Where a signed-in person goes when the backend says their account is erased (BE-04: every
 * authenticated route except DELETE /user-profile answers 410 `account_deleted`). Their data is
 * gone but removing the login did not finish; that page lets them finish it.
 */
export const ACCOUNT_ERASED_PATH = "/account-deleted?state=pending";

/** True for the backend's 410 "This account has been deleted." answer. */
export function isAccountErased(err: unknown): boolean {
  return err instanceof BackendError && err.status === 410;
}

export const isRecentLoginRequired = (err: unknown): boolean =>
  err instanceof BackendError && err.status === 403 && err.code === "recent_login_required";

/** The terms acceptance page (mirrors TERMS_ACCEPTANCE_PATH in features/sign-in/returnPaths.ts). */
export const TERMS_ACCEPTANCE_REDIRECT_PATH = "/terms-acceptance";

/**
 * True for the backend's 403 `terms_not_accepted`: the caller has not agreed to the terms in
 * force (terms acceptance). A new version can come into force while the app is open.
 */
export function isTermsNotAccepted(err: unknown): boolean {
  return err instanceof BackendError && err.status === 403 && err.code === "terms_not_accepted";
}
