import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Voiding an invoice releases its work log entries, so a void invoice showed no lines beside its
 * total. `invoices.voided_lines` keeps a copy of them. An existing void gets one only where it is
 * certain to be what was billed: every entry it released is still there, none has been saved since
 * the void (one transaction gives both rows the same updated_at) and together they come to the
 * invoice's stored subtotal. Any other void stays null and the apps say its lines were not kept.
 * updated_at is left alone, so an ETag a client holds still matches.
 */
export class KeepVoidedInvoiceLines1798551724000 implements MigrationInterface {
  name = "KeepVoidedInvoiceLines1798551724000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "voided_lines" jsonb`);
    await queryRunner.query(`
      UPDATE "invoices" "i"
         SET "voided_lines" = "kept"."lines"
        FROM (
          SELECT "v"."id",
                 jsonb_agg(
                   jsonb_build_object(
                     'date', to_char("w"."date", 'YYYY-MM-DD'),
                     'description', "w"."description",
                     'hoursWorked', "w"."hours_worked",
                     'hourlyRate', "w"."hourly_rate",
                     'amount', "w"."amount",
                     'notes', "w"."notes"
                   ) ORDER BY "w"."date", "w"."id"
                 ) AS "lines",
                 count(*) AS "entries",
                 sum("w"."amount") AS "amount",
                 max("w"."updated_at") AS "last_saved"
            FROM "invoices" "v"
            JOIN "work_log_entries" "w"
              ON "w"."user_id" = "v"."user_id" AND "w"."id" = ANY("v"."voided_entry_ids")
           WHERE "v"."status" = 'void'
           GROUP BY "v"."id"
        ) "kept"
       WHERE "i"."id" = "kept"."id"
         AND "kept"."entries" = cardinality("i"."voided_entry_ids")
         AND "kept"."amount" = "i"."subtotal"
         AND "kept"."last_saved" <= "i"."updated_at"
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`ALTER TABLE "invoices" DROP COLUMN IF EXISTS "voided_lines"`);
  }
}
