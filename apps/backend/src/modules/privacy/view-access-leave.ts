import { getUkCalendarDate } from "@flump/format";
import { In, IsNull, Not } from "typeorm";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../../common/parse-rows";
import { ViewAccess } from "../../entities/view-access.entity";

const CLEARED = z.object({ count: z.number() });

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

/**
 * Removes a viewer's address when they ask us to by email (privacy notice, "If someone gave you
 * view-only access"), which also ends the access. The person asking may have no account, and stored
 * addresses are encrypted, so every one is read and compared here. A link nobody opened is deleted;
 * opened access ends and stays as the giver's record. Safe to repeat. Says how many it found.
 */
export async function removeViewerAddress(
  manager: EntityManager,
  address: string,
  now: Date = new Date(),
): Promise<{ linksDeleted: number; accessCleared: number }> {
  const wanted = address.trim().toLowerCase();
  const held = await manager.getRepository(ViewAccess).find({
    where: { email: Not(IsNull()) },
    select: { id: true, email: true },
  });
  const ids = held.flatMap(({ id, email }) => (email?.toLowerCase() === wanted ? [id] : []));
  if (ids.length === 0) {
    return { linksDeleted: 0, accessCleared: 0 };
  }
  // Held first: a link opened since it was read is then cleared as opened access.
  await manager.query(
    `SELECT "id" FROM "view_accesses" WHERE "id" = ANY($1::uuid[]) ORDER BY "id" FOR UPDATE`,
    [ids],
  );
  const links = await manager.getRepository(ViewAccess).delete({
    id: In(ids),
    linkExpiresAt: Not(IsNull()),
  });
  const cleared: unknown = await manager.query(
    `WITH "cleared" AS (
       UPDATE "view_accesses"
       SET "ended_on" = COALESCE("ended_on", LEAST("ends_on", $2::date)),
           "viewer_user_id" = NULL, "email" = NULL, "token_hash" = NULL
       WHERE "id" = ANY($1::uuid[])
       RETURNING 1)
     SELECT count(*)::int AS "count" FROM "cleared"`,
    [ids, getUkCalendarDate(now)],
  );
  return {
    linksDeleted: links.affected ?? 0,
    accessCleared: parseFirstRow("view-access.remove-address", CLEARED, cleared).count,
  };
}
