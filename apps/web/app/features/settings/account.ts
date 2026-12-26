import { RECENT_LOGIN } from "@flump/copy/conflict";
import { PLAN_SETTINGS_PATH } from "~/features/plus/plusCopy";
import { ACCOUNT_ERASED_PATH } from "~/services/backend-error";

/**
 * Account deletion and data export (BE-04): shared between the settings UI and its server code.
 * The web app does not depend on @flump/api-contract, so the contract values are mirrored here
 * (as RESET_FINANCIAL_DATA_CONFIRMATION is): keep them equal to the contract.
 */

/** Must equal DELETE_USER_CONFIRMATION in @flump/api-contract; the backend requires it in the body. */
export const DELETE_ACCOUNT_CONFIRMATION = "DELETE";

/** Mirrors DeleteUserResponse in @flump/api-contract (`profile.deleteUser`). */
export interface DeleteUserResponse {
  status: "deleted" | "identity_pending";
}

/** Form intent the settings route action dispatches on. */
export const DELETE_ACCOUNT_INTENT = "delete-account";

/** Route that streams the export file (`profile.export`) through the web session. */
export const ACCOUNT_EXPORT_PATH = "/account/export";

/** Signed-out page shown once an account is deleted. */
export const ACCOUNT_DELETED_PATH = "/account-deleted";

/** Where a "Sign in again" round trip from the settings Data tab brings the person back to. */
export const REAUTH_RETURN_PATH = "/app/settings?tab=data";

/** Signed-in page that finishes an erased account's deletion (the backend answered 410). */
export const ACCOUNT_DELETION_PENDING_PATH = ACCOUNT_ERASED_PATH;

/**
 * The terms acceptance page (terms acceptance). Someone who has not agreed can delete their account
 * there, so a "Sign in again" round trip from it comes back to it.
 */
export const TERMS_ACCEPTANCE_PATH = "/terms-acceptance";

/** Profile, where "Sign in again" from changing the sign-in email comes back to. */
export const PROFILE_PATH = "/app/profile";

/** Settings, Household: starting to share there needs a recent sign-in. */
export const HOUSEHOLD_SETTINGS_PATH = "/app/settings?tab=household";

/** The page that accepts a household invitation, which needs a recent sign-in too. */
export const HOUSEHOLD_JOIN_PATH = "/household/join";

/** Where a person gives view-only access, which needs a recent sign-in. */
export const VIEW_ACCESS_GIVE_PATH = "/app/view-access/give";

export const CONNECT_AI_SETTINGS_PATH = "/app/settings?tab=connect-ai";

export const AI_SET_UP_PATH = "/app/start/ai";

const ROLLOUT_PATH = "/app/features";

export const SECURITY_SETTINGS_PATH = "/app/settings?tab=security";

/** The page a view-only link opens: somebody signs in there, or with another address. */
export const VIEW_JOIN_PATH = "/view/join";

/** The only return paths `/logout` and `/login` accept, so neither is an open redirect. */
const ALLOWED_RETURN_PATHS = [
  REAUTH_RETURN_PATH,
  ACCOUNT_DELETION_PENDING_PATH,
  TERMS_ACCEPTANCE_PATH,
  PROFILE_PATH,
  HOUSEHOLD_SETTINGS_PATH,
  HOUSEHOLD_JOIN_PATH,
  VIEW_ACCESS_GIVE_PATH,
  CONNECT_AI_SETTINGS_PATH,
  AI_SET_UP_PATH,
  ROLLOUT_PATH,
  SECURITY_SETTINGS_PATH,
  PLAN_SETTINGS_PATH,
  VIEW_JOIN_PATH,
] as const;
export type AllowedReturnPath = (typeof ALLOWED_RETURN_PATHS)[number];

/** True only for one of the allowed return paths, compared exactly. */
export function isAllowedReturnPath(value: unknown): value is AllowedReturnPath {
  return (ALLOWED_RETURN_PATHS as ReadonlyArray<unknown>).includes(value);
}

/**
 * The backend refuses delete, reset and starting to share with a household unless the person signed
 * in within the last 15 minutes (403, `error: "recent_login_required"`). Same words as the backend's message (keep the two in step).
 */
export const RECENT_LOGIN_MESSAGE = RECENT_LOGIN;

/** What the delete action returns when it does not redirect. */
export interface DeleteAccountActionData {
  outcome: "identity_pending" | "rate_limited" | "recent_login_required" | "failed";
}

export type DeleteAccountStatus = "idle" | "submitting" | DeleteAccountActionData["outcome"];

/** Narrows unknown fetcher data to the delete action's shape. */
export function isDeleteAccountActionData(value: unknown): value is DeleteAccountActionData {
  const outcome = (value as { outcome?: unknown } | null | undefined)?.outcome;
  return (
    outcome === "identity_pending" ||
    outcome === "rate_limited" ||
    outcome === "recent_login_required" ||
    outcome === "failed"
  );
}
