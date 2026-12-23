type Env = Record<string, string | undefined>;

/**
 * The caller is an admin: listed in `BETA_ADMIN_USER_IDS`, comma-separated WorkOS user ids. Admins
 * use the owner's pages (rollout, feedback inbox, legal change emails, manual Flump Plus) and are
 * the testers of areas set to Testers.
 */
export function isBetaAdmin(env: Env, userId: string | undefined): boolean {
  const admins = (env.BETA_ADMIN_USER_IDS ?? "").split(",").map((id) => id.trim());
  return !!userId && admins.includes(userId);
}
