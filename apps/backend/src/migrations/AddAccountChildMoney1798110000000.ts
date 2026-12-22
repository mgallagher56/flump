import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

// Children's savings (owner, 22 Dec 2026): a savings or investment account can be marked as a
// child's money, which leaves it out of every total of the person's own. One additive boolean
// column on accounts, false for every existing account, so no figure changes until the person marks
// one. The CHECKs keep the mark on the two types that take it, and on every Junior ISA. Down is
// refused while any account is marked, since dropping the mark would count a child's money as the
// person's own without anyone asking.
const DOWN_REFUSAL =
  "accounts are marked as a child's money; reverting would count them as the person's own";

export class AddAccountChildMoney1798110000000 implements MigrationInterface {
  name = "AddAccountChildMoney1798110000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD COLUMN IF NOT EXISTS "child_money" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "CHK_accounts_child_money_type"`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_child_money_type"
         CHECK (NOT "child_money" OR "type" IN ('Saving', 'Investment'))`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "CHK_accounts_junior_isa_child_money"`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" ADD CONSTRAINT "CHK_accounts_junior_isa_child_money"
         CHECK ("account_subtype" IS DISTINCT FROM 'junior_isa' OR "child_money")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Locked before the check, so nothing can be marked between the check and the drop.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`LOCK TABLE "accounts" IN ACCESS EXCLUSIVE MODE`);
    const { present } = parseFirstRow(
      "accountChildMoney.down.column",
      z.object({ present: z.boolean() }),
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM information_schema.columns
                        WHERE table_schema = current_schema() AND table_name = 'accounts'
                          AND column_name = 'child_money') AS "present"`,
      ),
    );
    if (present) {
      const { found } = parseFirstRow(
        "accountChildMoney.down.found",
        z.object({ found: z.boolean() }),
        await queryRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "accounts" WHERE "child_money") AS "found"`,
        ),
      );
      if (found) {
        throw new Error(DOWN_REFUSAL);
      }
    }
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "CHK_accounts_junior_isa_child_money"`,
    );
    await queryRunner.query(
      `ALTER TABLE "accounts" DROP CONSTRAINT IF EXISTS "CHK_accounts_child_money_type"`,
    );
    await queryRunner.query(`ALTER TABLE "accounts" DROP COLUMN IF EXISTS "child_money"`);
  }
}
