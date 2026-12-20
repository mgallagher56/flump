import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Adds `receipt_drive_file_id` to tax_records: the Google Drive file a receipt was copied from,
 * so the record can link back to the original. Nullable and empty for every existing row, so the
 * add takes no rewrite. The checks keep it to a Drive id's own characters (it is put into a
 * drive.google.com link) and only on a row that holds a receipt file.
 */
export class TaxRecordReceiptDriveFileId1797800100000 implements MigrationInterface {
  name = "TaxRecordReceiptDriveFileId1797800100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");

    await queryRunner.query(
      'ALTER TABLE "tax_records" ADD COLUMN IF NOT EXISTS "receipt_drive_file_id" character varying(128)',
    );
    await queryRunner.query(
      `ALTER TABLE "tax_records" DROP CONSTRAINT IF EXISTS "CHK_tax_records_receipt_drive_file_id"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tax_records" ADD CONSTRAINT "CHK_tax_records_receipt_drive_file_id" CHECK ("receipt_drive_file_id" IS NULL OR ("receipt_drive_file_id" ~ '^[A-Za-z0-9_-]{10,128}$' AND "receipt_key" IS NOT NULL))`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "tax_records" DROP CONSTRAINT IF EXISTS "CHK_tax_records_receipt_drive_file_id"`,
    );
    await queryRunner.query(
      'ALTER TABLE "tax_records" DROP COLUMN IF EXISTS "receipt_drive_file_id"',
    );
  }
}
