import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Year plan (owner, 22 Dec 2026): the month the person's year starts. Nullable with no default, so
 * adding it is metadata-only and existing rows read as "the next 12 months".
 */
export const YEAR_START_MONTH_CONSTRAINT = "CHK_user_profiles_year_start_month";

export class AddProfileYearStartMonth1798600000000 implements MigrationInterface {
  name = "AddProfileYearStartMonth1798600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "year_start_month" smallint',
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${YEAR_START_MONTH_CONSTRAINT}"`,
    );
    // A plain CHECK is fine here. The migration runs in one transaction, so the ACCESS EXCLUSIVE
    // lock from ADD COLUMN is held to commit anyway and a NOT VALID then VALIDATE split would save
    // nothing. The column is new, nullable and null on every row, and user_profiles is small, so
    // the check's scan is quick and the lock is held only briefly.
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${YEAR_START_MONTH_CONSTRAINT}" CHECK ("year_start_month" BETWEEN 1 AND 12)`,
    );
  }

  /** Drops the constraint and the column. A chosen month is a preference, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${YEAR_START_MONTH_CONSTRAINT}"`,
    );
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "year_start_month"');
  }
}
