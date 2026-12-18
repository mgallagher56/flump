import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * How a person is paid: how often (monthly, every 4 weeks, fortnightly or weekly) and whether pay
 * is a set salary or an hourly rate times usual hours. `annual_salary` stays the one yearly figure
 * every page reads; for hourly pay the profile write works it out from these answers.
 *
 * Every existing row was a monthly salary, so the defaults keep each person's figures as they are.
 * The checks hold what the API contract allows. user_profiles has one row per person, so adding
 * the columns with constant defaults is quick. Idempotent: IF NOT EXISTS and a dropped-then-added
 * check.
 */
export class AddPayFrequencyAndHourlyPay1797600000000 implements MigrationInterface {
  name = "AddPayFrequencyAndHourlyPay1797600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "pay_frequency" varchar NOT NULL DEFAULT 'monthly'`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "pay_basis" varchar NOT NULL DEFAULT 'salary'`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "hourly_rate" numeric(12,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "usual_hours_a_week" numeric(5,2)`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "CHK_user_profiles_pay"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "CHK_user_profiles_pay" CHECK (` +
        `"pay_frequency" IN ('monthly', 'four-weekly', 'fortnightly', 'weekly') ` +
        `AND "pay_basis" IN ('salary', 'hourly') ` +
        `AND ("hourly_rate" IS NULL OR "hourly_rate" >= 0) ` +
        `AND ("usual_hours_a_week" IS NULL OR ("usual_hours_a_week" >= 0 AND "usual_hours_a_week" <= 168)))`,
    );
  }

  /** Drops the answers. The salary an hourly answer set stays saved as a yearly salary. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "CHK_user_profiles_pay"`,
    );
    for (const column of ["usual_hours_a_week", "hourly_rate", "pay_basis", "pay_frequency"]) {
      await queryRunner.query(`ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "${column}"`);
    }
  }
}
