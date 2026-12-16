import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Voiding an invoice released its work log entries and kept no record of them, so a void could
 * never be undone. `invoices.voided_entry_ids` keeps the ids a void released; restoring the
 * invoice to draft links them back. Existing voids keep an empty list (nothing was recorded).
 * Safe at any time: the old app never reads or writes the column.
 */
export class InvoiceVoidedEntries1797460000000 implements MigrationInterface {
  name = "InvoiceVoidedEntries1797460000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "voided_entry_ids" uuid[] NOT NULL DEFAULT '{}'`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN IF EXISTS "voided_entry_ids"`);
  }
}
