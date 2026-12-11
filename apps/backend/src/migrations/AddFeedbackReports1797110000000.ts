import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * "Send feedback" (spec 11 Dec 2026): `feedback_reports` holds each note a signed-in person sends,
 * read by the owner in the admin inbox. Only what they typed plus kind, source, app version and
 * platform. Deleted with the account (USER_DATA_REGISTRY).
 */
export const FEEDBACK_DOWN_REFUSAL =
  "feedback_reports has rows; reverting would delete what people sent";

export class AddFeedbackReports1797110000000 implements MigrationInterface {
  name = "AddFeedbackReports1797110000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "feedback_reports" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "kind" character varying(16) NOT NULL,
        "message" text NOT NULL,
        "source" character varying(64) NOT NULL,
        "app_version" character varying(32) NOT NULL,
        "platform" character varying(16) NOT NULL,
        "status" character varying(16) NOT NULL DEFAULT 'new',
        "github_issue_url" character varying(300),
        "trello_card_url" character varying(300),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_feedback_reports_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_feedback_reports_values" CHECK (
          "kind" IN ('bug', 'problem', 'idea')
          AND "platform" IN ('web', 'ios', 'android')
          AND "status" IN ('new', 'accepted', 'dismissed')
          AND char_length("message") BETWEEN 1 AND 4000
        )
      )
    `);
    // Erasure and the export read by user id; the admin inbox reads newest first.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_feedback_reports_user_created" ON "feedback_reports" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_feedback_reports_created_at" ON "feedback_reports" ("created_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the table would lose every report. While any row exists the revert is refused
    // unchanged; the lock is taken before the check, so nothing is written in between.
    const table = parseFirstRow(
      "feedback.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"feedback_reports"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "feedback_reports" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "feedback.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "feedback_reports") AS "found"`),
      );
      if (rows.found) {
        throw new Error(FEEDBACK_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "feedback_reports"`);
  }
}
