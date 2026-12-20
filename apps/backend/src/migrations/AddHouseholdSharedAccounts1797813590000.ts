import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Per-item sharing in a household (E34 C4, behind the household switch). Additive only; no figure
 * changes.
 * - `household_shared_accounts`: one row for each account its owner shares with their household.
 *   `user_id` is the account's owner (the person who shared it), never the other member.
 *   FK_household_shared_accounts_household: households(id) ON DELETE CASCADE, so closing the
 *   household (leaving or erasure, which delete it) removes every share, and a later household
 *   starts with nothing shared (G8, H7).
 *   FK_household_shared_accounts_account: accounts(id) ON DELETE CASCADE, so deleting an account
 *   (or a reset or erasure, which delete accounts) removes its share.
 * A link table rather than a column on accounts, so a share belongs to one household only.
 */
const SHARED_ACCOUNTS_DOWN_REFUSAL =
  "household_shared_accounts has rows; reverting would unshare every shared account";

export class AddHouseholdSharedAccounts1797813590000 implements MigrationInterface {
  name = "AddHouseholdSharedAccounts1797813590000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "household_shared_accounts" (
        "household_id" uuid NOT NULL,
        "account_id" uuid NOT NULL,
        "user_id" character varying NOT NULL,
        CONSTRAINT "PK_household_shared_accounts" PRIMARY KEY ("household_id", "account_id"),
        CONSTRAINT "FK_household_shared_accounts_household" FOREIGN KEY ("household_id")
          REFERENCES "households" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_household_shared_accounts_account" FOREIGN KEY ("account_id")
          REFERENCES "accounts" ("id") ON DELETE CASCADE
      )
    `);
    // The account cascade and the erasure sweep (by user_id) each read through an index.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_household_shared_accounts_account_id"
       ON "household_shared_accounts" ("account_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_household_shared_accounts_user_id"
       ON "household_shared_accounts" ("user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping the table would unshare every shared account without either person asking. While
    // any row exists the revert is refused unchanged. The lock is taken before the row check, so
    // nothing can be shared between the check and the drop.
    const table = parseFirstRow(
      "householdSharedAccounts.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(
        `SELECT to_regclass('"household_shared_accounts"') IS NOT NULL AS "present"`,
      ),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "household_shared_accounts" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "householdSharedAccounts.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "household_shared_accounts") AS "found"`,
        ),
      );
      if (rows.found) {
        throw new Error(SHARED_ACCOUNTS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "household_shared_accounts"`);
  }
}
