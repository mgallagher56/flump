import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

export const PLANS_DOWN_REFUSAL = "plans has rows; reverting would delete people's saved plans";

export class AddPlans1798685000000 implements MigrationInterface {
  name = "AddPlans1798685000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "plans" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "name" text NOT NULL,
        "changes" text NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_plans_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_plans_user_updated" ON "plans" ("user_id", "updated_at")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const table = parseFirstRow(
      "plans.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"plans"') IS NOT NULL AS "present"`),
    );
    if (!table.present) {
      return;
    }
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "plans" IN ACCESS EXCLUSIVE MODE`);
    const rows = parseFirstRow(
      "plans.down.rows",
      z.object({ found: z.boolean() }),
      await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "plans") AS "found"`),
    );
    if (rows.found) {
      throw new Error(PLANS_DOWN_REFUSAL);
    }
    await queryRunner.query(`DROP TABLE "plans"`);
  }
}
