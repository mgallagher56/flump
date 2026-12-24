import type { EntityManager } from "typeorm";

/** `query()` gives `[rows, count]` for DELETE. */
const affectedOf = (result: unknown): number =>
  Array.isArray(result) && typeof result[1] === "number" ? result[1] : 0;

/**
 * Takes a person out of their household (E34 C3): deletes the household itself, so the database's
 * ON DELETE CASCADE removes both member rows, and deletes the person's own open invitation link.
 * Nothing else changes: each person's accounts were always their own rows (G7), and the other
 * person loses only their membership row.
 *
 * The one leave function, used by POST /household/leave (HouseholdService.leave) and by account
 * erasure (AccountDeletionService, before its sweep). It lives in the privacy module so the erasure
 * can call it without the privacy module depending on the household module. Safe to repeat: with
 * nothing to leave it deletes nothing. It writes no audit event (HouseholdService.leave
 * records the leaver's own, H6) and sends nothing (CD6, G5).
 * Run it inside a transaction that holds the person's user-data lock (shared or exclusive); the
 * erasure's second pass needs none, as the tombstone has already ended the person's writes.
 *
 * Lock order for everything that locks the household row: the user-data lock, then (HouseholdService only) the per-person
 * household lock, then the household row, then what hangs off it (members, shares). So nothing that
 * touches the person's accounts, and through them their shares, may come before this call.
 */
export async function leaveHousehold(
  manager: EntityManager,
  userId: string,
): Promise<{ households: number; invitations: number }> {
  const households = affectedOf(
    await manager.query(
      `DELETE FROM "households"
       WHERE "id" IN (SELECT "household_id" FROM "household_members" WHERE "user_id" = $1)`,
      [userId],
    ),
  );
  const invitations = affectedOf(
    await manager.query(`DELETE FROM "household_invitations" WHERE "inviter_user_id" = $1`, [
      userId,
    ]),
  );
  return { households, invitations };
}

/**
 * Holds the household a person is in, if any, until the transaction ends. Taken before anything of
 * theirs is deleted: closing a household locks it first and its shares after, while deleting a
 * person's accounts and lines locks their shares first, so without this the two could each wait for
 * the other. Each share write and the shared budget's switches take the same row first.
 */
async function holdHousehold(manager: EntityManager, userId: string): Promise<void> {
  await manager.query(
    `SELECT h."id" FROM "households" h
     JOIN "household_members" v ON v."household_id" = h."id"
     WHERE v."user_id" = $1
     FOR UPDATE OF h`,
    [userId],
  );
}

/**
 * As `holdHousehold`, for a write that removes or changes many of the person's rows at once and
 * leaves them in the household (a change set, an import or its undo): the household cannot close
 * until it ends, while the other member's own writes go on.
 */
export async function keepHouseholdOpen(manager: EntityManager, userId: string): Promise<void> {
  await manager.query(
    `SELECT h."id" FROM "households" h
     JOIN "household_members" v ON v."household_id" = h."id"
     WHERE v."user_id" = $1
     FOR KEY SHARE OF h`,
    [userId],
  );
}

/**
 * Stops sharing the housing line and clears the retirement estimate kept for the household view, for
 * a financial data reset (E34 C5, C6). The rent or mortgage it reads
 * is cleared, and the shares of saved lines and accounts go with their rows; this one is a switch on
 * the member row, which a reset keeps, so without this the next rent the person saved would be shared
 * without them asking (G2). The time the estimate was worked out stays, so resetting cannot be used
 * to work it out again inside its 30 days (DPIA 12F). The household is held first, as `holdHousehold` says.
 */
export async function stopSharingHousing(manager: EntityManager, userId: string): Promise<void> {
  await holdHousehold(manager, userId);
  await manager.query(
    `UPDATE "household_members" SET "shares_housing_line" = false, "retirement_estimate" = NULL
     WHERE "user_id" = $1 AND ("shares_housing_line" OR "retirement_estimate" IS NOT NULL)`,
    [userId],
  );
}
