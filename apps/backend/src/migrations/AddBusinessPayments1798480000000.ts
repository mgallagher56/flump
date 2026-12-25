import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";
import { RECEIPT_DELETION_FUNCTION } from "./ReceiptObjectStorage1797100000000";

/**
 * What was paid for a business (owner, 22 Dec 2026): `business_payments`, each with who paid, when
 * the business paid its owner back, and a receipt. Deleted with the account and cleared by a
 * financial reset (USER_DATA_REGISTRY). Each foreign key covers the row and its owner together, so
 * a payment can never hang on somebody else's business or cost. A deleted cost leaves its payments.
 *
 * A receipt is an object in receipt storage, as a tax record's is: the same trigger function queues
 * its key for deletion whenever the row is deleted or the key changes.
 */
export const BUSINESS_PAYMENTS_DOWN_REFUSAL =
  "business_payments has rows; reverting would delete people's business payments";
const TRIGGER = "TRG_business_payments_queue_receipt_deletion";

export class AddBusinessPayments1798480000000 implements MigrationInterface {
  name = "AddBusinessPayments1798480000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    // A database built from the entities already has the table, as it is after
    // BusinessOwnsItsRecords1798670000000: with no user_id to index. It has no trigger.
    const payments = parseFirstRow(
      "businessPayments.up.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"business_payments"') IS NOT NULL AS "present"`),
    );
    if (!payments.present) {
      await this.createTable(queryRunner);
    }
    await queryRunner.query(`DROP TRIGGER IF EXISTS "${TRIGGER}" ON "business_payments"`);
    await queryRunner.query(`
      CREATE TRIGGER "${TRIGGER}"
      AFTER DELETE OR UPDATE OF "receipt_key" ON "business_payments"
      FOR EACH ROW EXECUTE FUNCTION "${RECEIPT_DELETION_FUNCTION}"()`);
  }

  private async createTable(queryRunner: QueryRunner): Promise<void> {
    // What a payment's foreign key to its cost points at.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_business_costs_id_user" ON "business_costs" ("id", "user_id")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_payments" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "business_id" uuid NOT NULL,
        "cost_id" uuid,
        "name" character varying(120) NOT NULL,
        "paid_to" character varying(120),
        "amount" numeric(12,2) NOT NULL,
        "original_amount" numeric(12,2),
        "original_currency" character varying(3),
        "rate" numeric(16,6),
        "paid_on" date NOT NULL,
        "paid_by" character varying(10) NOT NULL,
        "share_percent" smallint,
        "repaid_on" date,
        "notes" text,
        "receipt_filename" character varying(255),
        "receipt_mime_type" character varying(100),
        "receipt_key" character varying(64),
        "receipt_size" integer,
        "receipt_attached_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_business_payments_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_business_payments_amount" CHECK ("amount" > 0),
        CONSTRAINT "CHK_business_payments_original" CHECK (
          ("original_amount" IS NULL) = ("original_currency" IS NULL)
          AND ("original_amount" IS NULL OR "original_amount" > 0)
          AND ("rate" IS NULL OR "rate" > 0 AND "original_amount" IS NOT NULL)
        ),
        CONSTRAINT "CHK_business_payments_paid_by" CHECK ("paid_by" IN ('business', 'owner')),
        CONSTRAINT "CHK_business_payments_share" CHECK ("share_percent" BETWEEN 1 AND 99),
        CONSTRAINT "CHK_business_payments_repaid"
          CHECK ("repaid_on" IS NULL OR "paid_by" = 'owner'),
        CONSTRAINT "CHK_business_payments_receipt_key"
          CHECK ("receipt_key" IS NULL OR "receipt_key" ~ '^receipts/[0-9a-f]{32}$'),
        CONSTRAINT "CHK_business_payments_receipt" CHECK (
          ("receipt_key" IS NULL) = ("receipt_size" IS NULL)
          AND ("receipt_size" IS NULL OR "receipt_size" > 0)
          AND ("receipt_key" IS NULL) = ("receipt_filename" IS NULL)
          AND ("receipt_key" IS NULL) = ("receipt_mime_type" IS NULL)
          AND ("receipt_key" IS NULL) = ("receipt_attached_at" IS NULL)
        ),
        CONSTRAINT "FK_business_payments_business" FOREIGN KEY ("business_id", "user_id")
          REFERENCES "businesses" ("id", "user_id") ON DELETE CASCADE,
        CONSTRAINT "FK_business_payments_cost" FOREIGN KEY ("cost_id", "user_id")
          REFERENCES "business_costs" ("id", "user_id") ON DELETE SET NULL ("cost_id")
      )
    `);
    for (const [name, columns] of [
      ["IDX_business_payments_user", `"user_id"`],
      ["IDX_business_payments_business", `"business_id", "user_id"`],
      ["IDX_business_payments_cost", `"cost_id", "user_id"`],
    ]) {
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "${name}" ON "business_payments" (${columns})`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // While any payment exists the revert is refused unchanged. The lock is taken before the
    // check, so nothing is written in between.
    const table = parseFirstRow(
      "businessPayments.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"business_payments"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "business_payments" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "businessPayments.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "business_payments") AS "found"`),
      );
      if (rows.found) {
        throw new Error(BUSINESS_PAYMENTS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "business_payments"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_business_costs_id_user"`);
  }
}
