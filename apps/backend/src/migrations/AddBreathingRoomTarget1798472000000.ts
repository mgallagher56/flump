import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The person's own Breathing room target (owner, 22 Dec 2026): how many months of essentials they
 * want their savings to cover. Nullable with no default, so adding it is metadata-only and every
 * existing profile reads as "no target". The 120 is finance-engine's
 * MAX_BREATHING_ROOM_TARGET_MONTHS.
 */
export const BREATHING_ROOM_TARGET_CONSTRAINT = "CHK_user_profiles_breathing_room_target_months";

export class AddBreathingRoomTarget1798472000000 implements MigrationInterface {
  name = "AddBreathingRoomTarget1798472000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Every page reads this table: a wait for its lock fails the boot rather than queue them.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      'ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "breathing_room_target_months" smallint',
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${BREATHING_ROOM_TARGET_CONSTRAINT}"`,
    );
    // Validated at once: the column is new and null on every row, so the scan is quick.
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${BREATHING_ROOM_TARGET_CONSTRAINT}" CHECK ("breathing_room_target_months" BETWEEN 1 AND 120)`,
    );
  }

  /** Drops the constraint and the column, and with it each saved target. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Every page reads this table: a wait for its lock fails the boot rather than queue them.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${BREATHING_ROOM_TARGET_CONSTRAINT}"`,
    );
    await queryRunner.query(
      'ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "breathing_room_target_months"',
    );
  }
}
