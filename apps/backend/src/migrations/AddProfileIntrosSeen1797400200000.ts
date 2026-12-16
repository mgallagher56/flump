import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The intro for new users (Marc, 16 Dec 2026): the tour and the section intros the person has
 * seen, so web and phone show each once. NOT NULL DEFAULT '{}' (a constant default, so adding it
 * is metadata-only on Postgres 11+): every existing row reads as nothing seen. Which keys are
 * allowed and that none repeats is checked by the API (profile-view.ts), so an intro added later
 * needs no migration.
 *
 * First merged as AddProfileIntrosSeen1797400000000, the same timestamp as FlumpPlusBilling, which
 * landed alongside it. A database that already ran it under the old name runs it again under this
 * one, which changes nothing (ADD COLUMN IF NOT EXISTS).
 */
export class AddProfileIntrosSeen1797400200000 implements MigrationInterface {
  name = "AddProfileIntrosSeen1797400200000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "intros_seen" text[] NOT NULL DEFAULT '{}'`,
    );
  }

  /** Drops the column. Which intros were seen is app state, not financial data. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "intros_seen"');
  }
}
