import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Store events in any order (23 Dec 2026, the verify-plus-payments skill). Two times an App Store or
 * Google Play grant did not keep, so an old event could undo a newer one:
 * - `entitlement_grants.refund_decided_at`: when the last refund, or reversal of one, was made.
 * - `entitlement_grants.attributed_at`: when the newest event that named the owner was made.
 * Null for every grant so far; the webhook then falls back to when the grant was last written.
 */
export class OrderStoreEvents1798550000000 implements MigrationInterface {
  name = "OrderStoreEvents1798550000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      ALTER TABLE "entitlement_grants"
        ADD COLUMN IF NOT EXISTS "refund_decided_at" timestamptz,
        ADD COLUMN IF NOT EXISTS "attributed_at" timestamptz`);
  }

  /** Loses only the two times: the grants themselves, and who has them, stay as they are. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      ALTER TABLE "entitlement_grants"
        DROP COLUMN IF EXISTS "attributed_at",
        DROP COLUMN IF EXISTS "refund_decided_at"`);
  }
}
