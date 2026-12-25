import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * One order for Home's cards and charts (owner, 25 Dec 2026). Nullable with no default, so adding
 * it is metadata-only and existing rows read as "the order Home starts with". What it may hold is
 * checked by the API (profile-view.ts), so a card added later needs no migration.
 */
export class AddProfileHomeLayout1799010000000 implements MigrationInterface {
  name = "AddProfileHomeLayout1799010000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "home_layout" jsonb',
    );
  }

  /** Drops it. The order of Home is a preference, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "home_layout"');
  }
}
