import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

export const RECEIPT_KEY_CHECK = "CHK_tax_records_receipt_key";
export const RECEIPT_SIZE_CHECK = "CHK_tax_records_receipt_size";
export const RECEIPT_DELETION_TRIGGER = "TRG_tax_records_queue_receipt_deletion";
export const RECEIPT_DELETION_FUNCTION = "flump_queue_receipt_object_deletion";

/**
 * Receipts move from Postgres to object storage (cost fix, Marc 11 Dec 2026). Schema only: no
 * receipt is read, moved or deleted here, and no network call is made (migrations run at boot).
 * The receipts already in `receipt_data` are moved afterwards by the job
 * `bun run --cwd apps/backend receipts:to-object-storage`, which is safe to repeat.
 *
 * - `tax_records.receipt_key` and `receipt_size`: the object's opaque key and the file's size.
 *   Both nullable, no default: adding them is metadata only.
 * - `receipt_object_deletions`: the durable queue of objects to delete (ReceiptObjectDeletion).
 * - A trigger on `tax_records` that queues the old key whenever a row with one is deleted or its
 *   key changes, inside the same transaction. So every path that removes a receipt (record delete,
 *   reset, erasure, a change set, a cascade) queues its object, and a rollback queues nothing.
 *
 * `receipt_data` stays; a later change drops it once the job has emptied it everywhere.
 */
export class ReceiptObjectStorage1797100000000 implements MigrationInterface {
  name = "ReceiptObjectStorage1797100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "tax_records" ADD COLUMN IF NOT EXISTS "receipt_key" character varying(64)',
    );
    await queryRunner.query(
      'ALTER TABLE "tax_records" ADD COLUMN IF NOT EXISTS "receipt_size" integer',
    );
    await queryRunner.query(
      `ALTER TABLE "tax_records" DROP CONSTRAINT IF EXISTS "${RECEIPT_KEY_CHECK}"`,
    );
    // Every column is null on every row now, so the checks scan nothing that can fail.
    await queryRunner.query(
      `ALTER TABLE "tax_records" ADD CONSTRAINT "${RECEIPT_KEY_CHECK}" CHECK ("receipt_key" IS NULL OR "receipt_key" ~ '^receipts/[0-9a-f]{32}$')`,
    );
    await queryRunner.query(
      `ALTER TABLE "tax_records" DROP CONSTRAINT IF EXISTS "${RECEIPT_SIZE_CHECK}"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tax_records" ADD CONSTRAINT "${RECEIPT_SIZE_CHECK}" CHECK (("receipt_key" IS NULL) = ("receipt_size" IS NULL) AND ("receipt_size" IS NULL OR "receipt_size" > 0))`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "receipt_object_deletions" (
        "object_key" character varying(64) NOT NULL,
        "due_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        CONSTRAINT "PK_receipt_object_deletions" PRIMARY KEY ("object_key")
      )`);
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_receipt_object_deletions_due_at" ON "receipt_object_deletions" ("due_at")',
    );
    // ON CONFLICT: a key already queued (an upload's own entry) becomes due now.
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "${RECEIPT_DELETION_FUNCTION}"() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF OLD."receipt_key" IS NOT NULL
           AND (TG_OP = 'DELETE' OR NEW."receipt_key" IS DISTINCT FROM OLD."receipt_key") THEN
          INSERT INTO "receipt_object_deletions" ("object_key", "due_at")
          VALUES (OLD."receipt_key", now())
          ON CONFLICT ("object_key") DO UPDATE SET "due_at" = LEAST("receipt_object_deletions"."due_at", EXCLUDED."due_at");
        END IF;
        RETURN NULL;
      END;
      $$`);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "${RECEIPT_DELETION_TRIGGER}" ON "tax_records"`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "${RECEIPT_DELETION_TRIGGER}"
      AFTER DELETE OR UPDATE OF "receipt_key" ON "tax_records"
      FOR EACH ROW EXECUTE FUNCTION "${RECEIPT_DELETION_FUNCTION}"()`);
  }

  /**
   * Refuses while any record points at an object: dropping the key would lose the receipt (its
   * bytes are only in the bucket). Run nothing back by hand; move receipts back first if ever
   * needed. With no keys, drops the trigger, the queue and the columns.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const stored: unknown = await queryRunner.query(
      'SELECT 1 AS "found" FROM "tax_records" WHERE "receipt_key" IS NOT NULL LIMIT 1',
    );
    if (Array.isArray(stored) && stored.length > 0) {
      throw new Error(
        "ReceiptObjectStorage down refused: tax records still point at receipts in object storage",
      );
    }
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "${RECEIPT_DELETION_TRIGGER}" ON "tax_records"`,
    );
    await queryRunner.query(`DROP FUNCTION IF EXISTS "${RECEIPT_DELETION_FUNCTION}"()`);
    await queryRunner.query('DROP TABLE IF EXISTS "receipt_object_deletions"');
    await queryRunner.query(
      `ALTER TABLE "tax_records" DROP CONSTRAINT IF EXISTS "${RECEIPT_SIZE_CHECK}"`,
    );
    await queryRunner.query(
      `ALTER TABLE "tax_records" DROP CONSTRAINT IF EXISTS "${RECEIPT_KEY_CHECK}"`,
    );
    await queryRunner.query('ALTER TABLE "tax_records" DROP COLUMN IF EXISTS "receipt_size"');
    await queryRunner.query('ALTER TABLE "tax_records" DROP COLUMN IF EXISTS "receipt_key"');
  }
}
