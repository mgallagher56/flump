import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";

const GroupRow = z.object({ id: z.string(), last: z.boolean() });

/**
 * Takes a person who is deleting their account out of every Split costs group. Where nobody else in
 * the group has a Flump account, nobody could ever open it again, so the whole group goes.
 * Otherwise the costs stay, because the others still need them, and the person's name and link are
 * cleared: they show as "Former member".
 *
 * Used by account erasure (AccountDeletionService). Safe to repeat. The groups are locked first, in
 * id order, and only then asked who is left, so when the last two people delete their accounts at
 * once the second one sees that the first has gone.
 */
export async function forgetSplitCosts(
  manager: EntityManager,
  userId: string,
): Promise<{ groupsDeleted: number; groupsLeft: number }> {
  await manager.query(
    `SELECT "id" FROM "split_groups"
     WHERE "id" IN (SELECT "group_id" FROM "split_people" WHERE "member_user_id" = $1)
     ORDER BY "id" FOR UPDATE`,
    [userId],
  );
  const groups = parseRows(
    "split-costs.forget",
    GroupRow,
    await manager.query(
      `SELECT mine."group_id" AS "id", NOT EXISTS (
         SELECT 1 FROM "split_people" other
         WHERE other."group_id" = mine."group_id"
           AND other."member_user_id" IS NOT NULL AND other."member_user_id" <> $1
       ) AS "last"
       FROM "split_people" mine WHERE mine."member_user_id" = $1`,
      [userId],
    ),
  );
  if (groups.length === 0) {
    return { groupsDeleted: 0, groupsLeft: 0 };
  }
  const last = groups.filter((g) => g.last).map((g) => g.id);
  await manager.query(`DELETE FROM "split_groups" WHERE "id" = ANY($1::uuid[])`, [last]);
  await manager.query(
    `UPDATE "split_people"
     SET "member_user_id" = NULL, "joined_at" = NULL, "name" = NULL, "has_left" = true, "updated_at" = now()
     WHERE "member_user_id" = $1`,
    [userId],
  );
  return { groupsDeleted: last.length, groupsLeft: groups.length - last.length };
}
