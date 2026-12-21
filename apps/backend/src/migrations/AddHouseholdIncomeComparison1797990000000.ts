import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The Child Benefit charge for two incomes (E34 C6, behind the household switch). Additive only; no
 * figure changes.
 * - `household_members.shares_income_comparison boolean NOT NULL DEFAULT false`: whether this
 *   person lets the household compare their income for the Child Benefit charge. Off for everyone
 *   (G2). It goes with the member row, so leaving or erasure (which delete the household and, by
 *   cascade, both member rows) removes it, and a later household starts with nothing shared (G8,
 *   H7).
 * A constant default makes the add metadata-only (no table rewrite).
 */
const COLUMN = "shares_income_comparison";
const DOWN_REFUSAL = "household income comparison is switched on; reverting would remove it";

export class AddHouseholdIncomeComparison1797990000000 implements MigrationInterface {
  name = "AddHouseholdIncomeComparison1797990000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "household_members" ADD COLUMN IF NOT EXISTS "${COLUMN}" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the column would switch someone's comparison off without them asking. While anyone
    // has it on the revert is refused unchanged. The table is locked before the check, so nothing
    // can be switched on between the check and the drop.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "household_members" IN ACCESS EXCLUSIVE MODE`);
    const present = parseFirstRow(
      "householdIncomeComparison.down.column",
      z.object({ present: z.boolean() }),
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM information_schema.columns
                        WHERE table_schema = current_schema() AND table_name = 'household_members'
                          AND column_name = $1) AS "present"`,
        [COLUMN],
      ),
    );
    if (present.present) {
      const rows = parseFirstRow(
        "householdIncomeComparison.down.found",
        z.object({ found: z.boolean() }),
        await queryRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "household_members" WHERE "${COLUMN}") AS "found"`,
        ),
      );
      if (rows.found) {
        throw new Error(DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`ALTER TABLE "household_members" DROP COLUMN IF EXISTS "${COLUMN}"`);
  }
}
