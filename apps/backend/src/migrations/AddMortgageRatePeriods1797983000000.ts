import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

// Mortgage rate start and end dates (owner, 20 Dec 2026: "allow setting the mortgage rate start
// and end dates so this can be accurate for mortgage rate changes during the year"). One additive
// nullable jsonb column on accounts, null for every account, existing ones included: null is the
// estimate as it always was (the account's one rate all year). The CHECK keeps a set value a JSON
// array. IF NOT EXISTS keeps up idempotent; down drops the column and its check (the estimate then
// uses the account's one rate again, and any dates set are lost).
export class AddMortgageRatePeriods1797983000000 implements MigrationInterface {
  name = "AddMortgageRatePeriods1797983000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "rate_periods" jsonb`);
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "CHK_accounts_rate_periods_array"`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_rate_periods_array"
         CHECK ("rate_periods" IS NULL OR jsonb_typeof("rate_periods") = 'array')`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "CHK_accounts_rate_periods_array"`,
    );
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN IF EXISTS "rate_periods"`);
  }
}
