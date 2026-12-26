import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

const PAYMENT_DAY_CHECK = "CHK_budget_entries_payment_day";

export class AddBudgetEntryPaymentDay1799030000000 implements MigrationInterface {
  name = "AddBudgetEntryPaymentDay1799030000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "budget_entries" ADD COLUMN IF NOT EXISTS "payment_day" smallint`,
    );
    await queryRunner.query(
      `ALTER TABLE "budget_entries" DROP CONSTRAINT IF EXISTS "${PAYMENT_DAY_CHECK}"`,
    );
    await queryRunner.query(
      `ALTER TABLE "budget_entries" ADD CONSTRAINT "${PAYMENT_DAY_CHECK}"
         CHECK ("payment_day" BETWEEN 1 AND 31)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "budget_entries" DROP CONSTRAINT IF EXISTS "${PAYMENT_DAY_CHECK}"`,
    );
    await queryRunner.query(`ALTER TABLE "budget_entries" DROP COLUMN IF EXISTS "payment_day"`);
  }
}
