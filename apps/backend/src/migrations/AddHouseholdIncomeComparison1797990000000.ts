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
 * - `households.income_comparison_higher_slot smallint NULL` and
 *   `households.income_comparison_worked_out_at timestamptz NULL`: the last answer to whose income
 *   is higher, kept so it is worked out again at most once every 30 days (owner, 21 December 2026;
 *   DPIA 12B). The slot (1 or 2) of the member with the higher income, NULL for equal; the time it
 *   was worked out, NULL when it never has been. A slot, not a user id, so the household row still
 *   holds no user id. It goes with the household on leaving or erasure, and switching the
 *   comparison off and on again keeps it.
 * A constant default and nullable columns make the adds metadata-only (no table rewrite).
 */
const COLUMN = "shares_income_comparison";
const HIGHER_SLOT = "income_comparison_higher_slot";
const WORKED_OUT_AT = "income_comparison_worked_out_at";
const CHECK = "CHK_households_income_comparison";
const DOWN_REFUSAL = "household income comparison is switched on; reverting would remove it";

export class AddHouseholdIncomeComparison1797990000000 implements MigrationInterface {
  name = "AddHouseholdIncomeComparison1797990000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "household_members" ADD COLUMN IF NOT EXISTS "${COLUMN}" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "households" ADD COLUMN IF NOT EXISTS "${HIGHER_SLOT}" smallint NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "households" ADD COLUMN IF NOT EXISTS "${WORKED_OUT_AT}" timestamptz NULL`,
    );
    // A slot is 1 or 2, and only an answer that was worked out names one.
    await queryRunner.query(`ALTER TABLE "households" DROP CONSTRAINT IF EXISTS "${CHECK}"`);
    await queryRunner.query(
      `ALTER TABLE "households" ADD CONSTRAINT "${CHECK}" CHECK ("${HIGHER_SLOT}" IS NULL OR ("${HIGHER_SLOT}" IN (1, 2) AND "${WORKED_OUT_AT}" IS NOT NULL))`,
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
    // The stored answer is only a copy that can be worked out again, so it goes without a check.
    await queryRunner.query(`ALTER TABLE "households" DROP CONSTRAINT IF EXISTS "${CHECK}"`);
    await queryRunner.query(`ALTER TABLE "households" DROP COLUMN IF EXISTS "${WORKED_OUT_AT}"`);
    await queryRunner.query(`ALTER TABLE "households" DROP COLUMN IF EXISTS "${HIGHER_SLOT}"`);
    await queryRunner.query(`ALTER TABLE "household_members" DROP COLUMN IF EXISTS "${COLUMN}"`);
  }
}
