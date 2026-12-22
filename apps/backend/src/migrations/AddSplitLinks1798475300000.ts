import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Split costs share links (owner, 22 Dec 2026, "guests can only look"). `split_links` holds a
 * group's one link and goes with the group. `split_people.joined_at` is when the person with that
 * account came in, set only while they have an account there: someone can end the access only of
 * people who joined after them. Until now the only way in was making the group.
 */
export class AddSplitLinks1798475300000 implements MigrationInterface {
  name = "AddSplitLinks1798475300000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "split_links" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "group_id" uuid NOT NULL,
        "token_hash" character varying(64) NOT NULL,
        "token" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_split_links_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_split_links_token_hash" UNIQUE ("token_hash"),
        CONSTRAINT "UQ_split_links_group" UNIQUE ("group_id"),
        CONSTRAINT "FK_split_links_group" FOREIGN KEY ("group_id")
          REFERENCES "split_groups" ("id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `ALTER TABLE "split_people" ADD COLUMN IF NOT EXISTS "joined_at" timestamptz`,
    );
    await queryRunner.query(
      `UPDATE "split_people" SET "joined_at" = "created_at"
       WHERE "member_user_id" IS NOT NULL AND "joined_at" IS NULL`,
    );
  }

  /** Links are only ever a way in, so losing them loses nothing anybody recorded. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`ALTER TABLE "split_people" DROP COLUMN IF EXISTS "joined_at"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "split_links"`);
  }
}
