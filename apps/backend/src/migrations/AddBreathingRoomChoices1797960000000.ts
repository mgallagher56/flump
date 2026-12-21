import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

// Breathing room's choices (owner, 20 Dec 2026): the accounts it does not draw on and the budget
// income lines that keep coming in. Two additive nullable text[] columns on user_profiles, null
// for every profile, existing ones included: null is the figure as it always was (every account
// drawn on, no income kept). IF NOT EXISTS keeps up idempotent; down drops both columns (Breathing
// room then draws on every account and keeps no income, as before).
export class AddBreathingRoomChoices1797960000000 implements MigrationInterface {
  name = "AddBreathingRoomChoices1797960000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "breathing_room_excluded_account_ids" text[]`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "breathing_room_kept_income_ids" text[]`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "breathing_room_kept_income_ids"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "breathing_room_excluded_account_ids"`,
    );
  }
}
