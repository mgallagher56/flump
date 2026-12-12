/**
 * Bank connection access (E19 D3-B). One switch, off for everyone except allowlisted owner
 * accounts. Reading and disconnecting existing connections is never gated. Since the rollout
 * flags (12 Dec 2026) this switch is the ceiling over the `bankSync` flag, which gates connect
 * and refresh through the API manifest (features/env-ceilings.ts).
 *
 * - `BANK_CONNECTIONS_ALLOWED_USER_IDS`: comma-separated WorkOS user ids that may connect.
 * - `BANK_CONNECTIONS_ENABLED=true`: open to every signed-in user. Defaults to off in
 *   production and on elsewhere so local development and tests keep working.
 */
export function isBankConnectionAllowed(
  env: Record<string, string | undefined>,
  userId: string | undefined,
): boolean {
  const allowed = (env.BANK_CONNECTIONS_ALLOWED_USER_IDS ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (userId && allowed.includes(userId)) {
    return true;
  }

  const flag = env.BANK_CONNECTIONS_ENABLED?.trim().toLowerCase();
  if (flag === "true") {
    return true;
  }
  if (flag === "false") {
    return false;
  }
  return env.NODE_ENV !== "production";
}
