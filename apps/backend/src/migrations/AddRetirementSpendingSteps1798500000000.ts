import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

const FOUND = z.object({ found: z.boolean() });

const SPENDING_STEPS_DOWN_REFUSAL =
  "retirement_plans holds saved spending changes; export or remove them before reverting";

/**
 * Spending that changes with age (E33): one additive column on retirement_plans, empty for every
 * saved plan. down is refused while any plan holds a change, since the column is their only store.
 */
export class AddRetirementSpendingSteps1798500000000 implements MigrationInterface {
  name = "AddRetirementSpendingSteps1798500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "retirement_plans" ADD COLUMN IF NOT EXISTS "spending_steps" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const column = parseFirstRow(
      "retirement-spending-steps.down.column",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'retirement_plans' AND column_name = 'spending_steps') AS "found"`,
      ),
    );
    if (!column.found) {
      return;
    }
    // Locked before the check, so no change is saved between it and the drop.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "retirement_plans" IN ACCESS EXCLUSIVE MODE`);
    const rows = parseFirstRow(
      "retirement-spending-steps.down.rows",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "retirement_plans" WHERE "spending_steps" <> '[]'::jsonb) AS "found"`,
      ),
    );
    if (rows.found) {
      throw new Error(SPENDING_STEPS_DOWN_REFUSAL);
    }
    await queryRunner.query(`ALTER TABLE "retirement_plans" DROP COLUMN "spending_steps"`);
  }
}
