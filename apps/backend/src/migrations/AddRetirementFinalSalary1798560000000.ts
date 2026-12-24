import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

const FOUND = z.object({ found: z.boolean() });

const FINAL_SALARY_DOWN_REFUSAL =
  "retirement_plans holds saved final salary pensions; export or remove them before reverting";

export class AddRetirementFinalSalary1798560000000 implements MigrationInterface {
  name = "AddRetirementFinalSalary1798560000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "retirement_plans" ADD COLUMN IF NOT EXISTS "final_salary_pensions" jsonb NOT NULL DEFAULT '[]'::jsonb`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const column = parseFirstRow(
      "retirement-final-salary.down.column",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM information_schema.columns WHERE table_schema = current_schema() AND table_name = 'retirement_plans' AND column_name = 'final_salary_pensions') AS "found"`,
      ),
    );
    if (!column.found) {
      return;
    }
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "retirement_plans" IN ACCESS EXCLUSIVE MODE`);
    const rows = parseFirstRow(
      "retirement-final-salary.down.rows",
      FOUND,
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM "retirement_plans" WHERE "final_salary_pensions" <> '[]'::jsonb) AS "found"`,
      ),
    );
    if (rows.found) {
      throw new Error(FINAL_SALARY_DOWN_REFUSAL);
    }
    await queryRunner.query(`ALTER TABLE "retirement_plans" DROP COLUMN "final_salary_pensions"`);
  }
}
