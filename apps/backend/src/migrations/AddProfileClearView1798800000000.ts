import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Clear view (owner, 25 Dec 2026): whether the person sees plain lists on one page in place of Home.
 * A constant default, so adding it is metadata-only, and every existing row reads as Full view.
 */
export class AddProfileClearView1798800000000 implements MigrationInterface {
  name = "AddProfileClearView1798800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "clear_view" boolean NOT NULL DEFAULT false',
    );
  }

  /** Drops it. Which view shows is a preference, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "clear_view"');
  }
}
