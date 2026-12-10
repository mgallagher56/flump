import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";
import type { SweepRunner } from "../integrity/name-encryption-sweep";

export const SEVERAL_GOALS_DOWN_REFUSAL =
  "an account has more than one goal; remove the extra goals before reverting";

/**
 * Lets an account hold several goals, such as a holiday and a car (owner, 10 Dec 2026): drops the
 * one-goal-per-account unique index. That index was also the one led by `account_id`, which the
 * accounts foreign key needs (an account's delete cascades through it), so a plain index takes its
 * place. The caps per account and per user are kept by AccountGoalService.
 */
export class AllowSeveralAccountGoals1796920000000 implements MigrationInterface {
  name = "AllowSeveralAccountGoals1796920000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_account_goals_account_id"`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_account_goals_account_id" ON "account_goals" ("account_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "account_goals" IN SHARE MODE`);
    const sqlRunner: Pick<SweepRunner, "query"> = queryRunner;
    const rows = await sqlRunner.query(
      `SELECT EXISTS (
         SELECT 1 FROM "account_goals" GROUP BY "account_id" HAVING count(*) > 1
       ) AS "found"`,
    );
    if (rows[0]?.found === true) {
      throw new Error(SEVERAL_GOALS_DOWN_REFUSAL);
    }
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_account_goals_account_id" ON "account_goals" ("account_id")`,
    );
    await queryRunner.query(`DROP INDEX IF EXISTS "IDX_account_goals_account_id"`);
  }
}
