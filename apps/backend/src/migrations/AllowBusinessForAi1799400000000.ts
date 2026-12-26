import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

const SETS = [
  "accounts",
  "budget",
  "debt",
  "selfAssessment",
  "workLog",
  "savingsGoals",
  "retirement",
  "profile",
];

const DROP_CHECK = `ALTER TABLE "ai_data_access" DROP CONSTRAINT IF EXISTS "CHK_ai_data_access_data_sets"`;
const setsCheck = (sets: ReadonlyArray<string>) =>
  `ALTER TABLE "ai_data_access" ADD CONSTRAINT "CHK_ai_data_access_data_sets" CHECK (` +
  `"data_sets" <@ ARRAY[${sets.map((set) => `'${set}'`).join(", ")}]::text[])`;

export class AllowBusinessForAi1799400000000 implements MigrationInterface {
  name = "AllowBusinessForAi1799400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(DROP_CHECK);
    await queryRunner.query(setsCheck([...SETS, "business"]));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `UPDATE "ai_data_access" SET "data_sets" = array_remove("data_sets", 'business'), ` +
        `"version" = "version" + 1, "updated_at" = now() WHERE 'business' = ANY("data_sets")`,
    );
    await queryRunner.query(DROP_CHECK);
    await queryRunner.query(setsCheck(SETS));
  }
}
