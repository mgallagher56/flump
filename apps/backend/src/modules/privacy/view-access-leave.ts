import { getUkCalendarDate } from "@flump/format";
import type { EntityManager } from "typeorm";

/**
 * Holds every access a person has given or been given until the transaction ends, in one order, so
 * two people who gave each other access can delete their accounts at once without each waiting for
 * the other. Before anything else touches those rows.
 */
async function holdViewAccess(manager: EntityManager, userId: string): Promise<void> {
  await manager.query(
    `SELECT "id" FROM "view_accesses"
     WHERE "giver_user_id" = $1 OR "viewer_user_id" = $1
     ORDER BY "id" FOR UPDATE`,
    [userId],
  );
}

/**
 * Ends the view-only access a person was given, when they delete their account (AccountDeletionService,
 * before its sweep). The row stays, because it is the giver's record of who could see their figures
 * (kept 13 months), without the person's address or account id. What the person gave goes with the
 * sweep. Safe to repeat: it finds no row the second time.
 */
export async function forgetViewedAccess(
  manager: EntityManager,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  await holdViewAccess(manager, userId);
  await manager.query(
    `UPDATE "view_accesses"
     SET "ended_on" = COALESCE("ended_on", LEAST("ends_on", $2::date)),
         "viewer_user_id" = NULL, "email" = NULL, "token_hash" = NULL
     WHERE "viewer_user_id" = $1`,
    [userId, getUkCalendarDate(now)],
  );
}

/**
 * Stops everybody seeing a person's figures when they reset their financial data: nobody they chose
 * for the old figures should find themselves looking at the new ones. Links nobody opened go, and
 * open access ends today and stays on the person's list. What the person was given is not theirs
 * to reset.
 */
export async function stopGivenAccess(
  manager: EntityManager,
  userId: string,
  now: Date = new Date(),
): Promise<void> {
  await holdViewAccess(manager, userId);
  await manager.query(
    `DELETE FROM "view_accesses" WHERE "giver_user_id" = $1 AND "link_expires_at" IS NOT NULL`,
    [userId],
  );
  await manager.query(
    `UPDATE "view_accesses"
     SET "ended_on" = $2::date, "token_hash" = NULL, "updated_at" = now()
     WHERE "giver_user_id" = $1 AND "ended_on" IS NULL AND "ends_on" >= $2::date`,
    [userId, getUkCalendarDate(now)],
  );
}
