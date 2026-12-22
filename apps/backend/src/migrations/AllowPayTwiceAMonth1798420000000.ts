import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/** The pay answers check, with the frequencies `pay_frequency` may hold. */
const payCheck = (frequencies: ReadonlyArray<string>) =>
  `ALTER TABLE "user_profiles" ADD CONSTRAINT "CHK_user_profiles_pay" CHECK (` +
  `"pay_frequency" IN (${frequencies.map((frequency) => `'${frequency}'`).join(", ")}) ` +
  `AND "pay_basis" IN ('salary', 'hourly') ` +
  `AND ("hourly_rate" IS NULL OR "hourly_rate" >= 0) ` +
  `AND ("usual_hours_a_week" IS NULL OR ("usual_hours_a_week" >= 0 AND "usual_hours_a_week" <= 168)))`;

const DROP_PAY_CHECK = `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "CHK_user_profiles_pay"`;

/**
 * Lets `pay_frequency` hold 'twice-monthly' (24 pay days a year). No row changes. Only the check on
 * the column is replaced; user_profiles has one row per person, so it is quick to validate.
 */
export class AllowPayTwiceAMonth1798420000000 implements MigrationInterface {
  name = "AllowPayTwiceAMonth1798420000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(DROP_PAY_CHECK);
    await queryRunner.query(
      payCheck(["monthly", "twice-monthly", "four-weekly", "fortnightly", "weekly"]),
    );
  }

  /**
   * Pay twice a month goes back to monthly: the yearly salary stays. An amount for one pay day is
   * cleared, since over 12 pay days it would no longer give that salary.
   */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `UPDATE "user_profiles" SET "pay_frequency" = 'monthly', "pay_day_amount" = NULL ` +
        `WHERE "pay_frequency" = 'twice-monthly'`,
    );
    await queryRunner.query(DROP_PAY_CHECK);
    await queryRunner.query(payCheck(["monthly", "four-weekly", "fortnightly", "weekly"]));
  }
}
