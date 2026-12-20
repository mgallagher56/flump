import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Retirement for two (E34 C6, behind the household switch). Additive only; no figure changes.
 * - `household_members.shares_retirement_estimate boolean NOT NULL DEFAULT false`: whether this
 *   person shares their own retirement estimate with the household. Off for everyone (G2). It goes
 *   with the member row, so leaving or erasure (which delete the household and, by cascade, both
 *   member rows) removes it, and a later household starts with nothing shared (G8, H7).
 * - `households.retirement_target_yearly_gbp numeric(12,2) NULL`: the household's own yearly
 *   retirement target, set or cleared by either member. Who set it is not stored (G4, G6). It goes
 *   with the household on leaving or erasure.
 * Constant defaults and a nullable column make both adds metadata-only (no table rewrite).
 */
const SHARES_COLUMN = "shares_retirement_estimate";
const TARGET_COLUMN = "retirement_target_yearly_gbp";
const RETIREMENT_DOWN_REFUSAL =
  "household retirement sharing or a household target is set; reverting would remove it";

export class AddHouseholdRetirement1797914827361 implements MigrationInterface {
  name = "AddHouseholdRetirement1797914827361";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "household_members" ADD COLUMN IF NOT EXISTS "${SHARES_COLUMN}" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "households" ADD COLUMN IF NOT EXISTS "${TARGET_COLUMN}" numeric(12,2) NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the columns would stop someone sharing, or clear a household's target, without
    // either person asking. While any is set the revert is refused unchanged. Both tables are
    // locked before the check, so nothing can be set between the check and the drop.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `LOCK TABLE "households", "household_members" IN ACCESS EXCLUSIVE MODE`,
    );
    const present = parseFirstRow(
      "householdRetirement.down.columns",
      z.object({ shares: z.boolean(), target: z.boolean() }),
      await queryRunner.query(
        `SELECT
           EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'household_members'
                     AND column_name = $1) AS "shares",
           EXISTS (SELECT 1 FROM information_schema.columns
                   WHERE table_schema = current_schema() AND table_name = 'households'
                     AND column_name = $2) AS "target"`,
        [SHARES_COLUMN, TARGET_COLUMN],
      ),
    );
    if (present.shares) {
      const rows = parseFirstRow(
        "householdRetirement.down.shares",
        z.object({ found: z.boolean() }),
        await queryRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "household_members" WHERE "${SHARES_COLUMN}") AS "found"`,
        ),
      );
      if (rows.found) {
        throw new Error(RETIREMENT_DOWN_REFUSAL);
      }
    }
    if (present.target) {
      const rows = parseFirstRow(
        "householdRetirement.down.target",
        z.object({ found: z.boolean() }),
        await queryRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "households" WHERE "${TARGET_COLUMN}" IS NOT NULL) AS "found"`,
        ),
      );
      if (rows.found) {
        throw new Error(RETIREMENT_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`ALTER TABLE "households" DROP COLUMN IF EXISTS "${TARGET_COLUMN}"`);
    await queryRunner.query(
      `ALTER TABLE "household_members" DROP COLUMN IF EXISTS "${SHARES_COLUMN}"`,
    );
  }
}
