import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * App colours (owner, 25 Dec 2026): the colour a person on Flump Plus picked for the app. Nullable
 * with no default, so adding it is metadata-only, and every existing row reads as mint.
 */
export class AddProfileAppColour1798810000000 implements MigrationInterface {
  name = "AddProfileAppColour1798810000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "app_colour" text',
    );
  }

  /** Drops it. The app's colour is a preference, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "app_colour"');
  }
}
