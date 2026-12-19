import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * In-app AI questions (19 Dec 2026):
 * - `ask_answers`: saved AI answers, text and slot ids only, one per person, question and set of
 *   figures (the unique index). Deleted when AI answers are turned off, by a financial reset and
 *   with the account.
 * - `ask_usage`: one row per question sent to the model, with tokens, cost and outcome. No figures
 *   and no answer text. Kept 13 months by the retention job; deleted with the account.
 * - `consents.kind` gains `ai_answers`: an open row is the person's opt-in.
 */
export const ASK_DOWN_REFUSAL =
  "ask_answers, ask_usage or ai_answers consents have rows; reverting would delete them";

const PRESENT = z.object({ present: z.boolean() });
const FOUND = z.object({ found: z.boolean() });

export class AddAskAnswersAndUsage1797700000000 implements MigrationInterface {
  name = "AddAskAnswersAndUsage1797700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ask_answers" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "question" character varying(32) NOT NULL,
        "figures_hash" character(64) NOT NULL,
        "answer" jsonb NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ask_answers_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_ask_answers_user_question_hash" ON "ask_answers" ("user_id", "question", "figures_hash")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "ask_usage" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "question" character varying(32) NOT NULL,
        "month" character(7) NOT NULL,
        "input_tokens" integer NOT NULL DEFAULT 0,
        "output_tokens" integer NOT NULL DEFAULT 0,
        "cache_read_tokens" integer NOT NULL DEFAULT 0,
        "cost_micro_usd" integer NOT NULL DEFAULT 0,
        "outcome" character varying(16) NOT NULL,
        "reason" character varying(32),
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_ask_usage_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_ask_usage_outcome" CHECK ("outcome" IN ('pending', 'shown', 'fallback', 'refused', 'check_failed'))
      )
    `);
    // The allowance and daily cap read one person's rows by time; the spend breaker and the
    // retention purge read every row by time.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ask_usage_user_created" ON "ask_usage" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_ask_usage_created" ON "ask_usage" ("created_at")`,
    );
    await queryRunner.query(`ALTER TABLE "consents" DROP CONSTRAINT IF EXISTS "CHK_consents_kind"`);
    await queryRunner.query(
      `ALTER TABLE "consents" ADD CONSTRAINT "CHK_consents_kind" CHECK ("kind" IN ('terms', 'ai_access', 'bank_access', 'ai_answers'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Reverting would lose saved answers, the usage log and opt-ins. While any row exists the
    // revert is refused unchanged; the locks are taken before the checks.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    for (const table of ["ask_answers", "ask_usage"]) {
      const present = parseFirstRow(
        "ask.down.table",
        PRESENT,
        await queryRunner.query(`SELECT to_regclass('"${table}"') IS NOT NULL AS "present"`),
      );
      if (!present.present) {
        continue;
      }
      await queryRunner.query(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "ask.down.rows",
        FOUND,
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "${table}") AS "found"`),
      );
      if (rows.found) {
        throw new Error(ASK_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`LOCK TABLE "consents" IN SHARE ROW EXCLUSIVE MODE`);
    const consents = parseFirstRow(
      "ask.down.consents",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "consents" WHERE "kind" = 'ai_answers') AS "found"`,
      ),
    );
    if (consents.found) {
      throw new Error(ASK_DOWN_REFUSAL);
    }
    await queryRunner.query(`ALTER TABLE "consents" DROP CONSTRAINT IF EXISTS "CHK_consents_kind"`);
    await queryRunner.query(
      `ALTER TABLE "consents" ADD CONSTRAINT "CHK_consents_kind" CHECK ("kind" IN ('terms', 'ai_access', 'bank_access'))`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "ask_usage"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "ask_answers"`);
  }
}
