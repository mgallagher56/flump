import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

export const BUDGET_MONTHS_CHECK = "CHK_budget_entries_months";
export const LINKED_NO_CHANGES_CHECK = "CHK_budget_entries_linked_no_amount_changes";

const CHECKS = [
  [
    BUDGET_MONTHS_CHECK,
    `("start_month" IS NULL OR "start_month" ~ '^[12][0-9]{3}-(0[1-9]|1[0-2])$')
     AND ("end_month" IS NULL OR "end_month" ~ '^[12][0-9]{3}-(0[1-9]|1[0-2])$')
     AND ("start_month" IS NULL OR "end_month" IS NULL OR "start_month" <= "end_month")`,
  ],
  ["CHK_budget_entries_amount_changes_array", `jsonb_typeof("amount_changes") = 'array'`],
  [LINKED_NO_CHANGES_CHECK, `"link_kind" IS NULL OR "amount_changes" = '[]'::jsonb`],
] as const;

// Budget lines with dates (owner, 22 Dec 2026): a line can start, end or change its amount in a set
// month. Three additive columns on budget_entries; every line saved before has no start, no end and
// no changes, so it counts in every month at its one amount, as it always did. The checks keep the
// months real and in order, the changes a JSON array, and a linked line without changes (its amount
// lives with the fact). IF NOT EXISTS keeps up idempotent; down drops the columns and checks (every
// line then counts in every month again, and any dates set are lost).
export class AddBudgetEntryDates1798100000000 implements MigrationInterface {
  name = "AddBudgetEntryDates1798100000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "budget_entries"
         ADD COLUMN IF NOT EXISTS "start_month" varchar(7),
         ADD COLUMN IF NOT EXISTS "end_month" varchar(7),
         ADD COLUMN IF NOT EXISTS "amount_changes" jsonb NOT NULL DEFAULT '[]'`,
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
         DROP COLUMN IF EXISTS "amount_changes",
         DROP COLUMN IF EXISTS "end_month",
         DROP COLUMN IF EXISTS "start_month"`,
    );
  }
}
