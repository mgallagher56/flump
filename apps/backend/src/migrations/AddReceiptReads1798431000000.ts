import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Reading receipts with AI (22 Dec 2026):
 * - `receipt_reads`: one row per receipt sent to the model, with its cost and outcome. Never the
 *   file or anything read from it. Kept 13 months by the retention job; deleted with the account.
 * - `consents.kind` gains `ai_receipts`: an open row is the person's opt-in.
 */
export const RECEIPT_READS_DOWN_REFUSAL =
  "receipt_reads or ai_receipts consents have rows; reverting would delete them";

const PRESENT = z.object({ present: z.boolean() });
const FOUND = z.object({ found: z.boolean() });

export class AddReceiptReads1798431000000 implements MigrationInterface {
  name = "AddReceiptReads1798431000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "receipt_reads" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "outcome" character varying(16) NOT NULL,
        "cost_micro_usd" integer NOT NULL DEFAULT 0,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_receipt_reads_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_receipt_reads_outcome" CHECK ("outcome" IN ('pending', 'read', 'not_receipt', 'failed'))
      )
    `);
    // The daily limit reads one person's rows by time; the spend cap and the retention purge read
    // every row by time.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_receipt_reads_user_created" ON "receipt_reads" ("user_id", "created_at")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_receipt_reads_created" ON "receipt_reads" ("created_at")`,
    );
    await queryRunner.query(`ALTER TABLE "consents" DROP CONSTRAINT IF EXISTS "CHK_consents_kind"`);
    await queryRunner.query(
      `ALTER TABLE "consents" ADD CONSTRAINT "CHK_consents_kind" CHECK ("kind" IN ('terms', 'ai_access', 'bank_access', 'ai_answers', 'ai_receipts'))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Reverting would lose the usage log and opt-ins. While any row exists the revert is refused
    // unchanged; the locks are taken before the checks.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    const table = parseFirstRow(
      "receipt-reads.down.table",
      PRESENT,
      await queryRunner.query(`SELECT to_regclass('"receipt_reads"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query(`LOCK TABLE "receipt_reads" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "receipt-reads.down.rows",
        FOUND,
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "receipt_reads") AS "found"`),
      );
      if (rows.found) {
        throw new Error(RECEIPT_READS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`LOCK TABLE "consents" IN SHARE ROW EXCLUSIVE MODE`);
    const consents = parseFirstRow(
      "receipt-reads.down.consents",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "consents" WHERE "kind" = 'ai_receipts') AS "found"`,
      ),
    );
    if (consents.found) {
      throw new Error(RECEIPT_READS_DOWN_REFUSAL);
    }
    await queryRunner.query(`ALTER TABLE "consents" DROP CONSTRAINT IF EXISTS "CHK_consents_kind"`);
    await queryRunner.query(
      `ALTER TABLE "consents" ADD CONSTRAINT "CHK_consents_kind" CHECK ("kind" IN ('terms', 'ai_access', 'bank_access', 'ai_answers'))`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "receipt_reads"`);
  }
}
