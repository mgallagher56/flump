import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Pay before tax typed as the amount for one pay day. `annual_salary` stays the one yearly figure
 * every page reads; the profile write works it out from this amount and `pay_frequency`.
 *
 * Null for every existing row: each salary was typed as a yearly figure or set by hourly pay.
 * user_profiles has one row per person, so the check is quick to validate. Idempotent: IF NOT
 * EXISTS and a dropped-then-added check.
 */
export class AddPayDayAmount1798410000000 implements MigrationInterface {
  name = "AddPayDayAmount1798410000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "pay_day_amount" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "CHK_user_profiles_pay_day_amount"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "CHK_user_profiles_pay_day_amount" ` +
        `CHECK ("pay_day_amount" IS NULL OR "pay_day_amount" >= 0)`,
    );
  }

  /** Drops the answer. The salary it set stays saved as a yearly salary. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "CHK_user_profiles_pay_day_amount"`,
    );
    await queryRunner.query(`ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "pay_day_amount"`);
  }
}
