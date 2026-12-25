import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Charts on Home (owner, 24 Dec 2026): the default charts that show, and the person's own. Both
 * nullable with no default, so adding them is metadata-only and existing rows read as "the default
 * charts". What each may hold is checked by the API (profile-view.ts), so a chart added later needs
 * no migration.
 */
export class AddProfileHomeCharts1798730000000 implements MigrationInterface {
  name = "AddProfileHomeCharts1798730000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "home_default_charts" text[], ADD COLUMN IF NOT EXISTS "home_charts" jsonb',
    );
  }

  /** Drops both. Which charts show is a preference, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "home_charts", DROP COLUMN IF EXISTS "home_default_charts"',
    );
  }
}
