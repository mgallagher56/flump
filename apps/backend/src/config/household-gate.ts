/**
 * The household switch (E34 slice C3). Households, household invitations, "What I share" and the
 * household view are built, and stay switched off.
 *
 * The switch is `HOUSEHOLD_ENABLED`. Only the exact value `true` turns it on; unset, empty or any
 * other value is off, in every environment (production, Railway, local and tests). With it off,
 * every household route answers like a route that does not exist, the web shows no entry point, no
 * invitation can be created or accepted and AI connections see nothing new.
 *
 * Only the owner turns it on, and only once these exist (owner ruling, 25 November
 * 2026, "Build it gated now"; plan docs/audit/plans/E34-shared-finances-research.md):
 * - The owner's approval of household DPIA addenda 12C to 12E (docs/legal/dpia-household.md). The
 *   owner approved sections 0 to 11 and 12F on 24 December 2026.
 * - A privacy notice and terms that cover households, released and in force.
 * A specialist charity's review (CD7) and approved help line wording (CD10) were conditions too until
 * the owner dropped both on 23 December 2026
 * (docs/audit/plans/decisions/2026-12-23-household-launch-conditions.md).
 *
 * Before turning it on, the public cookies page and the privacy notice must list the household
 * invitation cookie `flump_household_invite` (and the notice the household itself), and the
 * cookie's `NOT_LISTED` entry in apps/marketing/src/pages/CookiesPage/CookiesPage.test.tsx is
 * removed in the same change.
 *
 * A production-like process (NODE_ENV=production or Railway) refuses to boot with the switch on
 * while `HOUSEHOLD_LAUNCH_CONDITIONS_MET` is false (HouseholdGateError in boot-guards.ts). The owner
 * sets the constant to true in a PR of their own once the conditions are met, then sets the
 * variable. `bun scripts/check-household-gate.ts` (in check:laws) fails if the switch's default
 * becomes on or if any checked-in configuration turns it on.
 */
export const HOUSEHOLD_LAUNCH_CONDITIONS_MET = false;

/** The conditions, for the boot guard's message and the check. */
export const HOUSEHOLD_LAUNCH_CONDITIONS = [
  "the owner's approval of household DPIA addenda 12C to 12E",
  "a privacy notice and terms that cover households, released and in force",
] as const;

/** True only for `HOUSEHOLD_ENABLED=true` (trimmed, any case). Everything else is off. */
export function isHouseholdEnabled(env: Record<string, string | undefined>): boolean {
  return env.HOUSEHOLD_ENABLED?.trim().toLowerCase() === "true";
}
