import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Phone quick actions (Marc, 10 Dec 2026): the actions the person picked for the plus button menu.
 * Nullable with no default, so adding it is metadata-only and existing rows read as "not chosen"
 * (the default quick actions).
 */
export const QUICK_ACTIONS_CONSTRAINT = "CHK_user_profiles_quick_actions";

export class AddProfileQuickActions1795800000000 implements MigrationInterface {
  name = "AddProfileQuickActions1795800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "quick_actions" text[]',
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${QUICK_ACTIONS_CONSTRAINT}"`,
    );
    // Only the count is checked here: a saved pick holds at most four (an empty pick is allowed and
    // shows none). Which keys are allowed and that none repeats is checked by the API
    // (profile-view.ts), so an action added later needs no migration. A plain CHECK is fine, as for
    // phone_tabs: the column is null on every row and user_profiles is small.
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${QUICK_ACTIONS_CONSTRAINT}" CHECK (cardinality("quick_actions") <= 4)`,
    );
  }

  /** Drops the constraint and the column. A quick action pick is a preference, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${QUICK_ACTIONS_CONSTRAINT}"`,
    );
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "quick_actions"');
  }
}
