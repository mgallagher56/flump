import type { EntityManager } from "typeorm";

/**
 * Marks set-up as finished for someone whose account was filled another way (a saved import), so
 * Home opens instead of set-up. In the caller's transaction. The profile's version is left alone:
 * a profile change in the same import can still be undone, and an open Settings page still saves.
 */
export async function finishSetUpIn(em: EntityManager, userId: string): Promise<void> {
  await em.query(
    `UPDATE "user_profiles" SET "onboarding_completed" = true
     WHERE "user_id" = $1 AND "onboarding_completed" = false`,
    [userId],
  );
}
