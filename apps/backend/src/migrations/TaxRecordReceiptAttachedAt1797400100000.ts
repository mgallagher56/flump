import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Tracks when a receipt was attached to a tax record (`receipt_attached_at`), so the free-plan
 * 20-receipts-per-UK-tax-year allowance counts by attachment time rather than record date.
 * Backfills existing receipts from `updated_at`. The index is partial (rows with an attachment
 * time only): a full (user_id, receipt_attached_at) index leads with user_id like
 * IDX_tax_records_user_date and drew the planner away from it for the list of a user's records
 * (query-plans.integration.spec.ts). The count's range on receipt_attached_at implies the
 * predicate, so it still uses this index.
 */
export class TaxRecordReceiptAttachedAt1797400100000 implements MigrationInterface {
  name = "TaxRecordReceiptAttachedAt1797400100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");

    await queryRunner.query(
      'ALTER TABLE "tax_records" ADD COLUMN IF NOT EXISTS "receipt_attached_at" TIMESTAMP WITH TIME ZONE',
    );
    await queryRunner.query(
      `UPDATE "tax_records"
       SET "receipt_attached_at" = "updated_at"
       WHERE "receipt_attached_at" IS NULL
         AND ("receipt_key" IS NOT NULL OR "receipt_data" IS NOT NULL)`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_tax_records_user_receipt_attached_at" ON "tax_records" ("user_id", "receipt_attached_at") WHERE "receipt_attached_at" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_tax_records_user_receipt_attached_at"');
    await queryRunner.query(
      'ALTER TABLE "tax_records" DROP COLUMN IF EXISTS "receipt_attached_at"',
    );
  }
}
