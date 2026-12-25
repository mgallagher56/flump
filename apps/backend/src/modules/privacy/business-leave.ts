import { ConflictException } from "@nestjs/common";
import type { EntityManager } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";

const Found = z.object({ found: z.boolean() });
const Row = z.object({ id: z.string() });

export async function assertBusinessIsTheirsAlone(
  manager: Pick<EntityManager, "query">,
  userId: string,
): Promise<void> {
  await manager.query(`SELECT "id" FROM "businesses" WHERE "user_id" = $1 FOR UPDATE`, [userId]);
  const [others] = parseRows(
    "business.others",
    Found,
    await manager.query(
      `SELECT EXISTS (
         SELECT 1 FROM "business_members" m JOIN "businesses" b ON b."id" = m."business_id"
         WHERE b."user_id" = $1 AND m."member_user_id" IS NOT NULL) AS "found"`,
      [userId],
    ),
  );
  if (others?.found) {
    throw new ConflictException({
      code: "business_has_people",
      message:
        "Other people use your business. Hand it over, remove them or close the business first.",
    });
  }
}

export async function removeFromBusiness(
  manager: EntityManager,
  memberId: string,
): Promise<boolean> {
  await manager.query(
    `DELETE FROM "business_members" m
     WHERE m."id" = $1
       AND NOT EXISTS (SELECT 1 FROM "business_payments" p WHERE p."paid_by_member_id" = m."id")`,
    [memberId],
  );
  const kept = parseRows(
    "business.remove-member",
    Row,
    await manager.query(
      `WITH "kept" AS (
         UPDATE "business_members"
         SET "member_user_id" = NULL, "joined_at" = NULL, "invite_token_hash" = NULL,
             "invite_expires_at" = NULL, "left_at" = now(), "updated_at" = now()
         WHERE "id" = $1
         RETURNING "id")
       SELECT "id" FROM "kept"`,
      [memberId],
    ),
  );
  return kept.length > 0;
}

export async function forgetLeavers(manager: EntityManager, businessId: string): Promise<void> {
  await manager.query(
    `DELETE FROM "business_members" m
     WHERE m."business_id" = $1 AND m."left_at" IS NOT NULL
       AND (m."invite_expires_at" IS NULL OR m."invite_expires_at" <= now())
       AND NOT EXISTS (SELECT 1 FROM "business_payments" p WHERE p."paid_by_member_id" = m."id")`,
    [businessId],
  );
}

export async function leaveBusiness(manager: EntityManager, userId: string): Promise<boolean> {
  const theirs = `SELECT "business_id" FROM "business_members" WHERE "member_user_id" = $1`;
  await manager.query(`SELECT "id" FROM "businesses" WHERE "id" IN (${theirs}) FOR UPDATE`, [
    userId,
  ]);
  const [member] = parseRows(
    "business.leave",
    Row,
    await manager.query(`SELECT "id" FROM "business_members" WHERE "member_user_id" = $1`, [
      userId,
    ]),
  );
  if (!member) {
    return false;
  }
  await removeFromBusiness(manager, member.id);
  return true;
}
