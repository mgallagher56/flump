import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * How many children the person gets Child Benefit for (owner, 22 Dec 2026: "Yes, and save number of
 * children"), for the Child Benefit section of the Income page. A number only, no names or ages.
 * Nullable with no default, so adding it is metadata-only and every existing profile reads as "not
 * saved". The 12 is finance-engine's MAX_CHILD_BENEFIT_CHILDREN, the most the list offers.
 */
export const CHILD_BENEFIT_CHILDREN_CONSTRAINT = "CHK_user_profiles_child_benefit_children";

export class AddChildBenefitChildren1798400000000 implements MigrationInterface {
  name = "AddChildBenefitChildren1798400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Every page reads this table: a wait for its lock fails the boot rather than queue them.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "child_benefit_children" smallint',
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${CHILD_BENEFIT_CHILDREN_CONSTRAINT}"`,
    );
    // Validated at once: the column is new and null on every row, so the scan is quick.
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${CHILD_BENEFIT_CHILDREN_CONSTRAINT}" CHECK ("child_benefit_children" BETWEEN 1 AND 12)`,
    );
  }

  /** Drops the constraint and the column, and with it each saved number of children. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Every page reads this table: a wait for its lock fails the boot rather than queue them.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${CHILD_BENEFIT_CHILDREN_CONSTRAINT}"`,
    );
    await queryRunner.query(
      'ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "child_benefit_children"',
    );
  }
}
