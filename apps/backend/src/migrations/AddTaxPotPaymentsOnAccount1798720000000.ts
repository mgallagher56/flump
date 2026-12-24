import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The tax pot's choice to include payments on account (owner, 24 Dec 2026). Up adds one column to
 * user_profiles, off for every existing profile, so no figure changes. Down drops it: the choice is
 * lost, and nothing else reads it.
 */
export class AddTaxPotPaymentsOnAccount1798720000000 implements MigrationInterface {
  name = "AddTaxPotPaymentsOnAccount1798720000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "tax_pot_payments_on_account" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "tax_pot_payments_on_account"`,
    );
  }
}
