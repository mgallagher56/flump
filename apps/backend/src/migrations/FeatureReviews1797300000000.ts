import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Rollout flag reviews: `feature_reviews` holds the review steps the owner records for an area
 * before it moves up a stage (FEATURE_REVIEW_STEPS in the API contract). `checked_by` is a name as
 * typed (the owner or a tester), never a user id. No rows are added.
 */
export const FEATURE_REVIEWS_DOWN_REFUSAL =
  "feature_reviews has rows; reverting would delete the review records the owner kept";

export class FeatureReviews1797300000000 implements MigrationInterface {
  name = "FeatureReviews1797300000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "feature_reviews" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "feature_key" character varying(64) NOT NULL,
        "step" character varying(32) NOT NULL,
        "checked_by" character varying(80) NOT NULL,
        "checked_on" date NOT NULL,
        "link" character varying(500),
        "note" character varying(500),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_feature_reviews_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_feature_reviews_step" CHECK ("step" IN ('walkThrough', 'automatedTests', 'accessibility', 'copy', 'signOff', 'phoneOffline', 'testerWeek'))
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_feature_reviews_feature_key" ON "feature_reviews" ("feature_key")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the table would lose every review record the owner kept, with no copy. While any
    // row exists the revert is refused unchanged; the lock is taken before the check, so nothing
    // is written in between.
    const table = parseFirstRow(
      "featureReviews.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"feature_reviews"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "feature_reviews" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "featureReviews.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "feature_reviews") AS "found"`),
      );
      if (rows.found) {
        throw new Error(FEATURE_REVIEWS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "feature_reviews"`);
  }
}
