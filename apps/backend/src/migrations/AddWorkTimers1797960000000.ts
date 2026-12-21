import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The work timer (owner, 21 Dec 2026): `work_timers` holds the one running timer a person may have
 * (unique on user_id). Stopping it writes a work log entry and deletes the row. A timer started
 * from an entry points at it (`work_log_entry_id`, ON DELETE SET NULL: a deleted entry leaves the
 * timer saving a new entry). Deleted with the account and cleared by a financial reset
 * (USER_DATA_REGISTRY).
 */
export const WORK_TIMERS_DOWN_REFUSAL =
  "work_timers has rows; reverting would delete running timers";

export class AddWorkTimers1797960000000 implements MigrationInterface {
  name = "AddWorkTimers1797960000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "work_timers" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "started_at" timestamptz NOT NULL,
        "description" text NOT NULL,
        "client_name" character varying,
        "hourly_rate" numeric(12,2) NOT NULL,
        "work_log_entry_id" uuid,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_work_timers_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_work_timers_bounds" CHECK ("hourly_rate" >= 0),
        CONSTRAINT "FK_work_timers_work_log_entry" FOREIGN KEY ("work_log_entry_id")
          REFERENCES "work_log_entries" ("id") ON DELETE SET NULL
      )
    `);
    // One timer at a time per person; reads, erasure and the export go by user.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_work_timers_user" ON "work_timers" ("user_id")`,
    );
    // The foreign key's ON DELETE SET NULL looks timers up by entry when an entry is deleted.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_work_timers_work_log_entry" ON "work_timers" ("work_log_entry_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the table would lose every running timer. While any row exists the revert is
    // refused unchanged; the lock is taken before the check, so nothing is written in between.
    const table = parseFirstRow(
      "workTimers.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"work_timers"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "work_timers" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "workTimers.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "work_timers") AS "found"`),
      );
      if (rows.found) {
        throw new Error(WORK_TIMERS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "work_timers"`);
  }
}
