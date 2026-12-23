import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

// Closed accounts (owner, 22 Dec 2026): an account can be closed and keep its recorded months, so
// closing one does not take it out of past net worth. One additive nullable date on accounts, null
// for every existing account, so nothing changes until the person closes one. The CHECK holds a
// closed account at a balance of 0, so an app that does not know about closed accounts still adds
// up the right totals. Down is refused while any account is closed, since dropping the date would
// put it back among today's accounts without anyone asking.
export const CLOSED_ACCOUNTS_DOWN_REFUSAL =
  "accounts are closed; reverting would list them as open again";

export class AddAccountClosedOn1798477000000 implements MigrationInterface {
  name = "AddAccountClosedOn1798477000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "closed_on" date`);
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "CHK_accounts_closed_zero"`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_closed_zero"
         CHECK ("closed_on" IS NULL OR "balance" = 0)`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Locked before the check, so nothing can be closed between the check and the drop.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "accounts" IN ACCESS EXCLUSIVE MODE`);
    const { present } = parseFirstRow(
      "accountClosedOn.down.column",
      z.object({ present: z.boolean() }),
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM information_schema.columns
                        WHERE table_schema = current_schema() AND table_name = 'accounts'
                          AND column_name = 'closed_on') AS "present"`,
      ),
    );
    if (present) {
      const { found } = parseFirstRow(
        "accountClosedOn.down.found",
        z.object({ found: z.boolean() }),
        await queryRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "accounts" WHERE "closed_on" IS NOT NULL) AS "found"`,
        ),
      );
      if (found) {
        throw new Error(CLOSED_ACCOUNTS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "CHK_accounts_closed_zero"`,
    );
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN IF EXISTS "closed_on"`);
  }
}
