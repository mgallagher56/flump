import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * "Your year" (owner, 22 Dec 2026): the parts of the page the person hid. Nullable with no default,
 * so adding it is metadata-only and existing rows read as "nothing hidden". Which keys are allowed
 * is checked by the API (profile-view.ts), so a part added later needs no migration.
 */
export class AddProfileYourYearHidden1798475000000 implements MigrationInterface {
  name = "AddProfileYourYearHidden1798475000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "your_year_hidden" text[]',
    );
  }

  /** Drops the column. Which parts show is a preference, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "your_year_hidden"');
  }
}
