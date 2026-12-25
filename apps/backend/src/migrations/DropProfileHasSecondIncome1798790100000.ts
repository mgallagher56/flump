import type { MigrationInterface, QueryRunner } from "typeorm";
import { dropProfileColumn, restoreProfileColumn } from "../integrity/profile-column-drop";

/**
 * System audit slice 9 (decision 12): drops `user_profiles.has_second_income`, which nothing has
 * read since slice 9 part three (the second income figure alone says whether there is one).
 * Values that differ from the default go to the 30-day before-image first; down() re-adds the
 * column and restores them. See integrity/profile-column-drop.ts.
 */
export class DropProfileHasSecondIncome1798790100000 implements MigrationInterface {
  name = "DropProfileHasSecondIncome1798790100000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await dropProfileColumn(queryRunner, this.name);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await restoreProfileColumn(queryRunner, this.name);
  }
}
