import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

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
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${YEAR_START_MONTH_CONSTRAINT}" CHECK ("year_start_month" BETWEEN 1 AND 12)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${YEAR_START_MONTH_CONSTRAINT}"`,
    );
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "year_start_month"');
  }
}
