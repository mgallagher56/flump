import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Pay history (24 Dec 2026): `pay_history` holds one row for each time a person's pay changed, with
 * the month it was paid from. Deleted with the account and cleared by a financial reset
 * (USER_DATA_REGISTRY). Nothing is filled in for people who already have pay saved: their first row
 * is written when their pay next changes, from the pay the profile held until then.
 */
export const PAY_HISTORY_DOWN_REFUSAL =
  "pay_history has rows; reverting would delete saved pay history";

export class AddPayHistory1798590000000 implements MigrationInterface {
  name = "AddPayHistory1798590000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "pay_history" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "start_month" date,
        "kind" character varying NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_pay_history_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_pay_history_kind" CHECK ("kind" IN ('salary', 'hourly', 'take_home')),
        CONSTRAINT "CHK_pay_history_amount" CHECK ("amount" > 0),
        CONSTRAINT "CHK_pay_history_month" CHECK (
          "start_month" IS NULL OR EXTRACT(DAY FROM "start_month") = 1
        )
      )
    `);
    // One row for a person's month, and one at most with no month. Reads and erasure go by user.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_pay_history_user_month" ON "pay_history" ("user_id", "start_month") NULLS NOT DISTINCT`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the table would lose what a person typed. While any row exists the revert is refused
    // unchanged; the lock is taken before the check, so nothing is written in between.
    const table = parseFirstRow(
      "payHistory.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"pay_history"') IS NOT NULL AS "present"`),
    );
    if (!table.present) {
      return;
    }
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "pay_history" IN ACCESS EXCLUSIVE MODE`);
    const rows = parseFirstRow(
      "payHistory.down.rows",
      z.object({ found: z.boolean() }),
      await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "pay_history") AS "found"`),
    );
    if (rows.found) {
      throw new Error(PAY_HISTORY_DOWN_REFUSAL);
    }
    await queryRunner.query(`DROP TABLE "pay_history"`);
  }
}
