import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

export class AddProfileGoalOrder1798720000000 implements MigrationInterface {
  name = "AddProfileGoalOrder1798720000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "goal_order" jsonb',
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query('ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "goal_order"');
  }
}
