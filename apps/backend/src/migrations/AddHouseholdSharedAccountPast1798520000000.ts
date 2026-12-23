import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Sharing an account with a household starts from the month it is shared, not the past (owner, 23
 * December 2026):
 *
 * - `shares_from`: the first day of the London month the sharing began in. Earlier monthly balances
 *   stay private.
 * - `includes_past`: the owner's own choice to share the earlier ones too, off by default.
 *
 * A share that already exists gets this month and no past balances, the more private reading:
 * nobody chose the past. Adding a column with a default that does not change from row to row rewrites
 * nothing.
 */
const DOWN_REFUSAL =
  "household_shared_accounts has rows; reverting would share balances their owners kept private";

export class AddHouseholdSharedAccountPast1798520000000 implements MigrationInterface {
  name = "AddHouseholdSharedAccountPast1798520000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      ALTER TABLE "household_shared_accounts"
        ADD COLUMN IF NOT EXISTS "shares_from" date NOT NULL
          DEFAULT date_trunc('month', now() AT TIME ZONE 'Europe/London')::date,
        ADD COLUMN IF NOT EXISTS "includes_past" boolean NOT NULL DEFAULT false
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Without these columns every past balance of a shared account is shown again. While any row
    // exists the revert is refused unchanged; the lock comes first, so none can appear in between.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "household_shared_accounts" IN ACCESS EXCLUSIVE MODE`);
    const rows = parseFirstRow(
      "householdSharedAccountPast.down.rows",
      z.object({ found: z.boolean() }),
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "household_shared_accounts") AS "found"`,
      ),
    );
    if (rows.found) {
      throw new Error(DOWN_REFUSAL);
    }
    await queryRunner.query(`
      ALTER TABLE "household_shared_accounts"
        DROP COLUMN IF EXISTS "includes_past", DROP COLUMN IF EXISTS "shares_from"
    `);
  }
}
