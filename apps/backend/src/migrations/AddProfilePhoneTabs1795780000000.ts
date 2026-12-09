import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Phone bottom bar (owner, 9 Dec 2026): the three middle tabs the person picked. Nullable with no
 * default, so adding it is metadata-only and existing rows read as "not chosen" (the default three).
 */
export const PHONE_TABS_CONSTRAINT = "CHK_user_profiles_phone_tabs";

export class AddProfilePhoneTabs1795780000000 implements MigrationInterface {
  name = "AddProfilePhoneTabs1795780000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "phone_tabs" text[]',
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${PHONE_TABS_CONSTRAINT}"`,
    );
    // Only the count is checked here: a saved pick is exactly three. Which keys are allowed and
    // that none repeats is checked by the API (profile-view.ts), so a page added later needs no
    // migration. A plain CHECK is fine, as for check_in_day: the migration holds the ADD COLUMN
    // lock to commit anyway, the column is null on every row and user_profiles is small.
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${PHONE_TABS_CONSTRAINT}" CHECK (cardinality("phone_tabs") = 3)`,
    );
  }

  /** Drops the constraint and the column. A tab pick is a preference, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${PHONE_TABS_CONSTRAINT}"`,
    );
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "phone_tabs"');
  }
}
