import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Whether the person already had an account, or owed it, before they added it (owner, 24 December
 * 2026). Accounts already saved were never asked, so they get `false`: their history keeps starting
 * in their first recorded month and no figure anyone has seen changes. The default is then `true`,
 * so a new account counts as one they already had unless they say it is new money, bank accounts and
 * accounts added by a server from before this column included.
 */
export class AddAccountHeldBefore1798710000000 implements MigrationInterface {
  name = "AddAccountHeldBefore1798710000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      'ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "held_before" boolean NOT NULL DEFAULT false',
    );
    await queryRunner.query('ALTER TABLE "accounts" ALTER COLUMN "held_before" SET DEFAULT true');
  }

  /** Drops the answers: every history starts in its first recorded month again. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query('ALTER TABLE "accounts" DROP COLUMN IF EXISTS "held_before"');
  }
}
