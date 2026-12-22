import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Tax pot (owner, 22 Dec 2026; feature plan F8): the account a person keeps for their Self
 * Assessment bill.
 *
 * Up: `user_profiles.tax_pot_account_id uuid NULL`, so every existing profile reads as not chosen
 * and no figure changes. The foreign key is on (tax_pot_account_id, user_id) to accounts (id,
 * user_id), as budget lines have (LinkBudgetLinesToAccounts1795490000000, which made its unique
 * index), so a profile can only ever point at its own user's account. Deleting the account sets
 * only the choice to null. The index leads with the key's first column for that delete's lookup.
 *
 * Down: drops the column with its key and index. The choice is lost; nothing else reads it.
 */
export const TAX_POT_COLUMN = "tax_pot_account_id";
export const TAX_POT_FOREIGN_KEY = "FK_user_profiles_tax_pot_account";
export const TAX_POT_INDEX = "IDX_user_profiles_tax_pot_account";

export class AddTaxPotAccount1798474000000 implements MigrationInterface {
  name = "AddTaxPotAccount1798474000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    // Both locks up front, accounts first as the budget link migration takes them: adding the key
    // locks both tables, and no lock is then upgraded part way through.
    await queryRunner.query(`LOCK TABLE "accounts" IN SHARE ROW EXCLUSIVE MODE`);
    await queryRunner.query(`LOCK TABLE "user_profiles" IN ACCESS EXCLUSIVE MODE`);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD COLUMN IF NOT EXISTS "${TAX_POT_COLUMN}" uuid`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${TAX_POT_FOREIGN_KEY}"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" ADD CONSTRAINT "${TAX_POT_FOREIGN_KEY}"
       FOREIGN KEY ("${TAX_POT_COLUMN}", "user_id") REFERENCES "accounts" ("id", "user_id")
       ON DELETE SET NULL ("${TAX_POT_COLUMN}")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "${TAX_POT_INDEX}" ON "user_profiles" ("${TAX_POT_COLUMN}", "user_id") WHERE "${TAX_POT_COLUMN}" IS NOT NULL`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "accounts" IN SHARE ROW EXCLUSIVE MODE`);
    await queryRunner.query(`LOCK TABLE "user_profiles" IN ACCESS EXCLUSIVE MODE`);
    await queryRunner.query(`DROP INDEX IF EXISTS "${TAX_POT_INDEX}"`);
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP CONSTRAINT IF EXISTS "${TAX_POT_FOREIGN_KEY}"`,
    );
    await queryRunner.query(
      `ALTER TABLE "user_profiles" DROP COLUMN IF EXISTS "${TAX_POT_COLUMN}"`,
    );
  }
}
