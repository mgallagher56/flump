import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * A business's deadlines (`business_dates`), the money it received (`business_money_in`) and what
 * it had in the bank on a day (two columns on `businesses`), all as typed (owner, 25 Dec 2026).
 * They go with the business, so with its owner's account and a financial reset.
 *
 * It only adds, and what it adds may be empty, so the code before this one works on either side of it.
 */
export const BUSINESS_DATES_AND_MONEY_DOWN_REFUSAL =
  "a business has dates, money in or a balance; reverting would delete them";

export class AddBusinessDatesAndMoney1799000000000 implements MigrationInterface {
  name = "AddBusinessDatesAndMoney1799000000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      ALTER TABLE "businesses"
        ADD COLUMN IF NOT EXISTS "balance_amount" numeric(12,2),
        ADD COLUMN IF NOT EXISTS "balance_date" date,
        DROP CONSTRAINT IF EXISTS "CHK_businesses_balance",
        ADD CONSTRAINT "CHK_businesses_balance"
          CHECK (("balance_amount" IS NULL) = ("balance_date" IS NULL))`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_dates" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_id" uuid NOT NULL,
        "name" character varying(120) NOT NULL,
        "due_on" date NOT NULL,
        "repeats" character varying(10) NOT NULL,
        "done_on" date,
        "notes" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_business_dates_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_business_dates_repeats"
          CHECK ("repeats" IN ('never', 'monthly', 'quarterly', 'yearly'))
      )`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_money_in" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "business_id" uuid NOT NULL,
        "name" character varying(120) NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "received_on" date NOT NULL,
        "kind" character varying(10) NOT NULL,
        "notes" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_business_money_in_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_business_money_in_amount" CHECK ("amount" > 0),
        CONSTRAINT "CHK_business_money_in_kind" CHECK ("kind" IN ('sales', 'owner', 'other'))
      )`);
    // Apart from the tables: a database built from the entities has those and no foreign keys.
    for (const table of ["business_dates", "business_money_in"]) {
      await queryRunner.query(
        `CREATE INDEX IF NOT EXISTS "IDX_${table}_business" ON "${table}" ("business_id")`,
      );
      await queryRunner.query(`
        ALTER TABLE "${table}"
          DROP CONSTRAINT IF EXISTS "FK_${table}_business",
          ADD CONSTRAINT "FK_${table}_business" FOREIGN KEY ("business_id")
            REFERENCES "businesses" ("id") ON DELETE CASCADE`);
    }
  }

  /** Refused, with nothing changed, while there is anything it would delete. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    // Locked before the check, so nothing is written in between.
    await queryRunner.query(
      `LOCK TABLE "businesses", "business_dates", "business_money_in" IN ACCESS EXCLUSIVE MODE`,
    );
    const { found } = parseFirstRow(
      "businessDatesAndMoney.down.rows",
      z.object({ found: z.boolean() }),
      await queryRunner.query(`
        SELECT EXISTS (SELECT 1 FROM "business_dates")
          OR EXISTS (SELECT 1 FROM "business_money_in")
          OR EXISTS (SELECT 1 FROM "businesses" WHERE "balance_amount" IS NOT NULL) AS "found"`),
    );
    if (found) {
      throw new Error(BUSINESS_DATES_AND_MONEY_DOWN_REFUSAL);
    }
    await queryRunner.query(`DROP TABLE "business_money_in"`);
    await queryRunner.query(`DROP TABLE "business_dates"`);
    await queryRunner.query(`
      ALTER TABLE "businesses"
        DROP CONSTRAINT IF EXISTS "CHK_businesses_balance",
        DROP COLUMN "balance_amount",
        DROP COLUMN "balance_date"`);
  }
}
