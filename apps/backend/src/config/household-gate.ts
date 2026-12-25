/**
 * The household switch (E34 slice C3). Households, household invitations, "What I share" and the
 * household view.
 *
 * The switch is `HOUSEHOLD_ENABLED`. Only the exact value `true` turns it on; unset, empty or any
 * other value is off, in every environment (production, Railway, local and tests). With it off,
 * every household route answers like a route that does not exist, the web shows no entry point, no
 * invitation can be created or accepted and AI connections see nothing new.
 *
 * Only the owner turns it on. These had to exist first (owner ruling, 25 November 2026, "Build it
 * gated now"; plan docs/audit/plans/E34-shared-finances-research.md):
 * - The owner's approval of the household DPIA (docs/legal/dpia-household.md) and its addenda 12A to
 *   12F. Given on 22 and 24 December 2026.
 * - A privacy notice and terms that cover households, released. Notice 0.20 and terms 0.11 were
 *   released on 24 December 2026. They apply from 12 January 2027, and on 25 December the owner chose
 *   not to wait for that day, as Flump has no users besides them
 *   (docs/audit/plans/decisions/2026-12-25-households-open.md).
 * A specialist charity's review (CD7) and approved help line wording (CD10) were conditions too until
 * the owner dropped both on 23 December 2026
 * (docs/audit/plans/decisions/2026-12-23-household-launch-conditions.md).
 *
 * The cookies page lists the household invitation cookie `flump_household_invite` from version 0.9.
 *
 * A production-like process (NODE_ENV=production or Railway) refuses to boot with the switch on
 * while `HOUSEHOLD_LAUNCH_CONDITIONS_MET` is false (HouseholdGateError in boot-guards.ts). To close
 * households again, unset the variable first: with it on, false stops the backend starting. `bun scripts/check-household-gate.ts`
 * (in check:laws) fails if the switch's default becomes on or if any checked-in configuration turns
 * it on: the variable is set in the live environment only.
 */
export const HOUSEHOLD_LAUNCH_CONDITIONS_MET: boolean = true;

/** The conditions, for the boot guard's message and the check. */
export const HOUSEHOLD_LAUNCH_CONDITIONS = [
  "a privacy notice and terms that cover households, released",
] as const;

/** True only for `HOUSEHOLD_ENABLED=true` (trimmed, any case). Everything else is off. */
export function isHouseholdEnabled(env: Record<string, string | undefined>): boolean {
  return env.HOUSEHOLD_ENABLED?.trim().toLowerCase() === "true";
}
