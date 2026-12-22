import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Flump Plus for two (22 Dec 2026, docs/audit/plans/plus-for-two-plan.md):
 * - `entitlement_grants.people`: how many people a grant covers. Every grant so far covers one.
 * - `entitlement_grants.purchased_at`: when a store purchase was made, to put store events in order.
 * - `plus_invitations`: a payer's open link to the second place, as a hash.
 * - `plus_members`: who has that place, who pays, and when it ends if they were removed.
 */
export const PLUS_FOR_TWO_DOWN_REFUSAL =
  "a Flump Plus plan for two or a second person on one exists; reverting would lose it";

const FOUND = z.object({ found: z.boolean() });

export class AddPlusForTwo1798475400000 implements MigrationInterface {
  name = "AddPlusForTwo1798475400000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      ALTER TABLE "entitlement_grants"
        ADD COLUMN IF NOT EXISTS "people" smallint NOT NULL DEFAULT 1,
        ADD COLUMN IF NOT EXISTS "purchased_at" timestamptz,
        DROP CONSTRAINT IF EXISTS "CHK_entitlement_grants_people",
        ADD CONSTRAINT "CHK_entitlement_grants_people" CHECK (
          "people" = 1 OR ("people" = 2 AND "plan" IN ('monthly', 'annual'))
        )`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "plus_invitations" (
        "payer_user_id" character varying NOT NULL,
        "token_hash" character varying NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "expires_at" timestamptz NOT NULL,
        CONSTRAINT "PK_plus_invitations" PRIMARY KEY ("payer_user_id"),
        CONSTRAINT "UQ_plus_invitations_token_hash" UNIQUE ("token_hash")
      )`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "plus_members" (
        "member_user_id" character varying NOT NULL,
        "payer_user_id" character varying NOT NULL,
        "joined_at" timestamptz NOT NULL DEFAULT now(),
        "ends_at" timestamptz,
        CONSTRAINT "PK_plus_members" PRIMARY KEY ("member_user_id"),
        CONSTRAINT "UQ_plus_members_payer" UNIQUE ("payer_user_id"),
        CONSTRAINT "CHK_plus_members_two_people" CHECK ("member_user_id" <> "payer_user_id")
      )`);
  }

  /** Refused while anybody pays for two or is a second person: the locks come before the check. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      'LOCK TABLE "entitlement_grants", "plus_members" IN ACCESS EXCLUSIVE MODE',
    );
    const { found } = parseFirstRow(
      "plus-for-two.down",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "entitlement_grants" WHERE "people" = 2)
             OR EXISTS (SELECT 1 FROM "plus_members") AS "found"`,
      ),
    );
    if (found) {
      throw new Error(PLUS_FOR_TWO_DOWN_REFUSAL);
    }
    await queryRunner.query('DROP TABLE IF EXISTS "plus_members"');
    await queryRunner.query('DROP TABLE IF EXISTS "plus_invitations"');
    await queryRunner.query(`
      ALTER TABLE "entitlement_grants"
        DROP CONSTRAINT IF EXISTS "CHK_entitlement_grants_people",
        DROP COLUMN IF EXISTS "purchased_at",
        DROP COLUMN IF EXISTS "people"`);
  }
}
