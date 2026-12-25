import type { MigrationInterface, QueryRunner } from "typeorm";
import { dropProfileColumn, restoreProfileColumn } from "../integrity/profile-column-drop";

/**
 * System audit slice 9 (decision 12): drops `user_profiles.display_name`. Its last reader, the
 * household partner-name fallback, went in PR 1757 (released 25 December 2026); the profile API stopped carrying it in
 * slice 9 part three.
 * Values that differ from the default go to the 30-day before-image first; down() re-adds the
 * column and restores them. See integrity/profile-column-drop.ts.
 */
export class DropProfileDisplayName1798900000000 implements MigrationInterface {
  name = "DropProfileDisplayName1798900000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await dropProfileColumn(queryRunner, this.name);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await restoreProfileColumn(queryRunner, this.name);
  }
}
