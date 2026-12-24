import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

const ESTIMATE = "retirement_estimate";
const WORKED_OUT_AT = "retirement_estimate_at";
const CHECK = "CHK_household_members_retirement_estimate";

export class AddHouseholdRetirementKept1798612000000 implements MigrationInterface {
  name = "AddHouseholdRetirementKept1798612000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "household_members" ADD COLUMN IF NOT EXISTS "${ESTIMATE}" jsonb NULL`,
    );
    await queryRunner.query(
      `ALTER TABLE "household_members" ADD COLUMN IF NOT EXISTS "${WORKED_OUT_AT}" timestamptz NULL`,
    );
    await queryRunner.query(`ALTER TABLE "household_members" DROP CONSTRAINT IF EXISTS "${CHECK}"`);
    await queryRunner.query(
      `ALTER TABLE "household_members" ADD CONSTRAINT "${CHECK}" CHECK ("${ESTIMATE}" IS NULL OR "${WORKED_OUT_AT}" IS NOT NULL)`,
    );
  }

  /** The kept estimate is a copy that can be worked out again, so it goes without a check. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`ALTER TABLE "household_members" DROP CONSTRAINT IF EXISTS "${CHECK}"`);
    await queryRunner.query(
      `ALTER TABLE "household_members" DROP COLUMN IF EXISTS "${WORKED_OUT_AT}"`,
    );
    await queryRunner.query(`ALTER TABLE "household_members" DROP COLUMN IF EXISTS "${ESTIMATE}"`);
  }
}
