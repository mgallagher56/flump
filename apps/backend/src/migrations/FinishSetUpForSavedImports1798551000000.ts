import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Marks set-up as finished for people who filled their account through a saved import, which until
 * now left it unfinished, so Home sent them back to set-up. An import still saved (not undone) shows
 * as its batch, kept for 30 days, with an account, a budget line, a tax record or a work log entry
 * beside it, or at any age as the balances it wrote (source `agent`, which an undo takes away).
 */
export const FINISH_SET_UP_SQL = `
  UPDATE "user_profiles" p
  SET "onboarding_completed" = true
  WHERE p."onboarding_completed" = false
    AND (
      EXISTS (
        SELECT 1 FROM "account_details" d
        WHERE d."user_id" = p."user_id" AND d."source" = 'agent'
      )
      OR (
        EXISTS (
          SELECT 1 FROM "import_batches" b
          WHERE b."user_id" = p."user_id" AND b."status" = 'committed'
        )
        AND (
          EXISTS (SELECT 1 FROM "accounts" a WHERE a."user_id" = p."user_id")
          OR EXISTS (SELECT 1 FROM "budget_entries" e WHERE e."user_id" = p."user_id")
          OR EXISTS (SELECT 1 FROM "tax_records" t WHERE t."user_id" = p."user_id")
          OR EXISTS (SELECT 1 FROM "work_log_entries" w WHERE w."user_id" = p."user_id")
        )
      )
    )`;

export class FinishSetUpForSavedImports1798551000000 implements MigrationInterface {
  name = "FinishSetUpForSavedImports1798551000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(FINISH_SET_UP_SQL);
  }

  /** Nothing to put back: set-up finished this way and by its own last step look the same. */
  public async down(): Promise<void> {}
}
