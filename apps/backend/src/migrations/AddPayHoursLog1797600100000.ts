import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The hours log for hourly pay (18 Dec 2026): `pay_hours` holds each week or month of hours a
 * person logs, and `user_profiles.logged_hours_a_week` the average the server works out from the
 * newest rows. Deleted with the account and cleared by a financial reset (USER_DATA_REGISTRY).
 *
 * A stretch is 1 to 31 days (period_end - period_start <= 30) and holds at most 24 hours a day,
 * as the API contract allows. One stretch per start day per person (the unique index), and the
 * service refuses overlapping stretches.
 */
export const PAY_HOURS_DOWN_REFUSAL = "pay_hours has rows; reverting would delete logged hours";

export class AddPayHoursLog1797600100000 implements MigrationInterface {
  name = "AddPayHoursLog1797600100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "pay_hours" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "period_start" date NOT NULL,
        "period_end" date NOT NULL,
        "hours" numeric(6,2) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_pay_hours_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_pay_hours_bounds" CHECK (
          "hours" >= 0
          AND "period_end" >= "period_start"
          AND "period_end" - "period_start" <= 30
          AND "hours" <= 24 * ("period_end" - "period_start" + 1)
        )
      )
    `);
    // Reads, erasure and the export go by user; the newest stretches are read first.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_pay_hours_user_period" ON "pay_hours" ("user_id", "period_start")`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "logged_hours_a_week" numeric(5,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "CHK_user_profiles_logged_hours"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "CHK_user_profiles_logged_hours" CHECK (` +
        `"logged_hours_a_week" IS NULL OR ("logged_hours_a_week" >= 0 AND "logged_hours_a_week" <= 168))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the table would lose every logged stretch. While any row exists the revert is
    // refused unchanged; the lock is taken before the check, so nothing is written in between.
    const table = parseFirstRow(
      "payHours.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"pay_hours"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "pay_hours" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "payHours.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "pay_hours") AS "found"`),
      );
      if (rows.found) {
        throw new Error(PAY_HOURS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "CHK_user_profiles_logged_hours"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "logged_hours_a_week"`,
    );
    await queryRunner.query(`DROP TABLE IF EXISTS "pay_hours"`);
  }
}
