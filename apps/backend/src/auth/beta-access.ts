import { isProductionLike } from "./mcp-access";
import type { AuthenticatedUser } from "./token-verifier";

type Env = Record<string, string | undefined>;

/**
 * Closed-beta access (E19 A7, invite links). Public sign-up cannot be closed from code, so this is
 * the backstop: while the beta is invite-only, only these callers may use the API.
 *
 * - `BETA_ADMIN_USER_IDS`: comma-separated WorkOS user ids who create invite links. Always allowed.
 * - `BETA_ALLOWED_EMAILS`: comma-separated, case-insensitive. Needs an `email` claim in the token.
 * - `BETA_ALLOWED_USER_IDS`: comma-separated WorkOS user ids (`sub`). Works without an email claim.
 * - an active row in `beta_members` (removed_at null), written when someone redeems an invite link.
 *
 * The beta is open (no refusal) only when neither allowlist is set and either `BETA_OPEN=true` says
 * so, or the process is not production-like and no admin is set (a local or test run). Anything
 * else is invite-only, so a forgotten variable never opens the API to every WorkOS sign-up.
 * Production also refuses to boot with no allowlist, no admin and no `BETA_OPEN=true`
 * (`config/boot-guards.ts`).
 */
function parseList(value: string | undefined, lower: boolean): Array<string> {
  return (value ?? "")
    .split(",")
    .map((item) => (lower ? item.trim().toLowerCase() : item.trim()))
    .filter(Boolean);
}

/** Either env allowlist is set. */
export function isBetaRestricted(env: Env): boolean {
  return (
    parseList(env.BETA_ALLOWED_EMAILS, true).length > 0 ||
    parseList(env.BETA_ALLOWED_USER_IDS, false).length > 0
  );
}

/** `BETA_OPEN=true` (trimmed, case-insensitive): an unrestricted beta is intended. */
export function isBetaOpen(env: Env): boolean {
  return env.BETA_OPEN?.trim().toLowerCase() === "true";
}

/** At least one `BETA_ADMIN_USER_IDS` entry is set. */
export function hasBetaAdmins(env: Env): boolean {
  return parseList(env.BETA_ADMIN_USER_IDS, false).length > 0;
}

/** The caller is listed in `BETA_ADMIN_USER_IDS`. */
export function isBetaAdmin(env: Env, userId: string | undefined): boolean {
  return !!userId && parseList(env.BETA_ADMIN_USER_IDS, false).includes(userId);
}

/**
 * The one rule for whether the beta is invite-only, used by the AuthGuard, AI connection tokens,
 * Retirement and GET /app/beta, so they can never disagree.
 */
export function isBetaInviteOnly(env: Env): boolean {
  if (isBetaRestricted(env)) {
    return true;
  }
  if (isBetaOpen(env)) {
    return false;
  }
  return isProductionLike(env) || hasBetaAdmins(env);
}

/**
 * A caller known only by user id (an AI connection token carries no email), allowed without a
 * database read: open beta, an admin, or on `BETA_ALLOWED_USER_IDS`. Otherwise only an active
 * `beta_members` row lets them in (the AuthGate's `member` question). An email allowlist cannot
 * be matched without an email, so with only an email list and no id match, and no membership, the
 * token is refused (fail closed).
 */
export function isBetaUserIdAllowedByEnv(env: Env, userId: string): boolean {
  if (!isBetaInviteOnly(env)) {
    return true;
  }
  return isBetaAdmin(env, userId) || parseList(env.BETA_ALLOWED_USER_IDS, false).includes(userId);
}

/**
 * Allowed without a database read: open beta, an admin, or on an env allowlist. Otherwise only an
 * active `beta_members` row lets them in (the AuthGate's `member` question).
 */
export function isBetaUserAllowedByEnv(env: Env, user: AuthenticatedUser): boolean {
  if (isBetaUserIdAllowedByEnv(env, user.id)) {
    return true;
  }
  return isBetaEmailAllowedByEnv(env, user.email);
}

/** On `BETA_ALLOWED_EMAILS`. */
export function isBetaEmailAllowedByEnv(env: Env, address: string | undefined): boolean {
  const email = address?.trim().toLowerCase();
  return !!email && parseList(env.BETA_ALLOWED_EMAILS, true).includes(email);
}
