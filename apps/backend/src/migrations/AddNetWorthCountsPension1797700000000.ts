import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

// The pension net worth choice (owner, 19 Dec 2026: "allow the option to add pension in net
// worth, but don't include by default"). One additive column on user_profiles, off for every
// profile, existing ones included, so pensions leave net worth until the person turns it on.
// IF NOT EXISTS keeps up idempotent; down drops the column (net worth then counts pensions again,
// as it did before).
export class AddNetWorthCountsPension1797700000000 implements MigrationInterface {
  name = "AddNetWorthCountsPension1797700000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "net_worth_counts_pension" boolean NOT NULL DEFAULT false`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "net_worth_counts_pension"`,
    );
  }
}
