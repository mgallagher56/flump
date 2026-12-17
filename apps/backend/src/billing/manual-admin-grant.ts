/**
 * The fixed `provider_ref` of a beta admin's own manual Plus grant (`POST /beta/admin/plus`), one
 * per user, so `(source, provider_ref)` uniqueness makes the switch idempotent. `PlanService`
 * ignores a grant with this ref once the user is no longer in `BETA_ADMIN_USER_IDS`.
 */
export const manualAdminGrantProviderRef = (userId: string): string => `admin:${userId}`;
