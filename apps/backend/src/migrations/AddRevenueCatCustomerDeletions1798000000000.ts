import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

export const REVENUECAT_QUEUE_DOWN_REFUSAL =
  "revenuecat_customer_deletions still holds customers to delete; let the clean-up finish before reverting";

/**
 * `revenuecat_customer_deletions`: the durable queue account deletion writes to, so that the
 * erased person's RevenueCat customer is deleted too (`RevenueCatCleanup`). A new, empty table.
 */
export class AddRevenueCatCustomerDeletions1798000000000 implements MigrationInterface {
  name = "AddRevenueCatCustomerDeletions1798000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "revenuecat_customer_deletions" (
        "app_user_id" character varying(255) NOT NULL,
        "due_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        CONSTRAINT "PK_revenuecat_customer_deletions" PRIMARY KEY ("app_user_id")
      )`);
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_revenuecat_customer_deletions_due_at" ON "revenuecat_customer_deletions" ("due_at")',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    const table = parseFirstRow(
      "revenueCatCustomerDeletions.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(
        `SELECT to_regclass('revenuecat_customer_deletions') IS NOT NULL AS "present"`,
      ),
    );
    if (!table.present) {
      return;
    }
    // Dropping a waiting row would leave an erased person's record at RevenueCat for good.
    await queryRunner.query(`LOCK TABLE "revenuecat_customer_deletions" IN ACCESS EXCLUSIVE MODE`);
    const rows = parseFirstRow(
      "revenueCatCustomerDeletions.down.found",
      z.object({ found: z.boolean() }),
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "revenuecat_customer_deletions") AS "found"`,
      ),
    );
    if (rows.found) {
      throw new Error(REVENUECAT_QUEUE_DOWN_REFUSAL);
    }
    await queryRunner.query('DROP TABLE "revenuecat_customer_deletions"');
  }
}
