import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

export const DUE_MONTHS_YEARLY_CHECK = "CHK_budget_entries_due_months_yearly";
export const ONE_OFF_CHECK = "CHK_budget_entries_one_off";

const CHECKS = [
  [
    "CHK_budget_entries_due_months",
    `CASE WHEN jsonb_typeof("due_months") = 'array'
          THEN jsonb_array_length("due_months") <= 12
           AND "due_months" <@ '[1,2,3,4,5,6,7,8,9,10,11,12]'::jsonb
          ELSE false END`,
  ],
  [
    DUE_MONTHS_YEARLY_CHECK,
    `"due_months" = '[]'::jsonb OR ("frequency" = 'annual' AND "link_kind" IS NULL AND NOT "one_off")`,
  ],
  [
    ONE_OFF_CHECK,
    `NOT "one_off" OR ("frequency" = 'annual' AND "link_kind" IS NULL AND "start_month" IS NOT NULL
     AND "end_month" IS NOT NULL AND "amount_changes" = '[]'::jsonb)`,
  ],
] as const;

export class AddBudgetEntryBills1798580000000 implements MigrationInterface {
  name = "AddBudgetEntryBills1798580000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "budget_entries"
         ADD COLUMN IF NOT EXISTS "due_months" jsonb NOT NULL DEFAULT '[]',
         ADD COLUMN IF NOT EXISTS "one_off" boolean NOT NULL DEFAULT false`,
    );
    for (const [name, rule] of CHECKS) {
      await queryRunner.query(`ALTER TABLE "budget_entries" DROP CONSTRAINT IF EXISTS "${name}"`);
      await queryRunner.query(
        `ALTER TABLE "budget_entries" ADD CONSTRAINT "${name}" CHECK (${rule})`,
      );
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    for (const [name] of CHECKS) {
      await queryRunner.query(`ALTER TABLE "budget_entries" DROP CONSTRAINT IF EXISTS "${name}"`);
    }
    await queryRunner.query(
      `ALTER TABLE "budget_entries"
         DROP COLUMN IF EXISTS "one_off",
         DROP COLUMN IF EXISTS "due_months"`,
    );
  }
}
