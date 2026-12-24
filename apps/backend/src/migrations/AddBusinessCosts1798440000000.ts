import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The Business area (owner, 22 Dec 2026): `businesses` holds the one company a person keeps costs
 * for (unique on user_id) and `business_costs` what it pays for. Both are deleted with the account
 * and cleared by a financial reset (USER_DATA_REGISTRY). The foreign key covers the business and
 * its owner together, so a cost can never hang on somebody else's business.
 */
export const BUSINESS_COSTS_DOWN_REFUSAL =
  "businesses has rows; reverting would delete people's business costs";

export class AddBusinessCosts1798440000000 implements MigrationInterface {
  name = "AddBusinessCosts1798440000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // A database built from the entities already has both tables, as they are after
    // BusinessOwnsItsRecords1798670000000: with no user_id on a cost to index.
    const costs = parseFirstRow(
      "businessCosts.up.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"business_costs"') IS NOT NULL AS "present"`),
    );
    if (costs.present) {
      return;
    }
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "businesses" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "name" character varying(120) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_businesses_id" PRIMARY KEY ("id"),
        CONSTRAINT "UQ_businesses_id_user" UNIQUE ("id", "user_id")
      )
    `);
    // One business a person; reads, erasure and the export go by user.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "IDX_businesses_user" ON "businesses" ("user_id")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_costs" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "user_id" character varying NOT NULL,
        "business_id" uuid NOT NULL,
        "name" character varying(120) NOT NULL,
        "paid_to" character varying(120),
        "amount" numeric(12,2),
        "original_amount" numeric(12,2),
        "original_currency" character varying(3),
        "rate" numeric(16,6),
        "frequency" character varying(10) NOT NULL,
        "status" character varying(10) NOT NULL,
        "due_date" date,
        "share_percent" smallint,
        "notes" text,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_business_costs_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_business_costs_frequency"
          CHECK ("frequency" IN ('monthly', 'yearly', 'once', 'as-you-go')),
        CONSTRAINT "CHK_business_costs_status" CHECK ("status" IN ('active', 'planned', 'ended')),
        CONSTRAINT "CHK_business_costs_amount" CHECK (
          "amount" > 0 AND "amount" IS NOT NULL
          OR "amount" IS NULL AND "frequency" = 'as-you-go'
        ),
        CONSTRAINT "CHK_business_costs_original" CHECK (
          ("original_amount" IS NULL) = ("original_currency" IS NULL)
          AND ("original_amount" IS NULL OR "original_amount" > 0 AND "amount" IS NOT NULL)
          AND ("rate" IS NULL OR "rate" > 0 AND "original_amount" IS NOT NULL)
        ),
        CONSTRAINT "CHK_business_costs_share" CHECK ("share_percent" BETWEEN 1 AND 99),
        CONSTRAINT "FK_business_costs_business" FOREIGN KEY ("business_id", "user_id")
          REFERENCES "businesses" ("id", "user_id") ON DELETE CASCADE
      )
    `);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_business_costs_user" ON "business_costs" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_business_costs_business" ON "business_costs" ("business_id", "user_id")`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // While any business exists the revert is refused unchanged. The lock is taken before the
    // check, so nothing is written in between. A cost cannot exist without its business.
    const table = parseFirstRow(
      "businessCosts.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"businesses"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "businesses" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "businessCosts.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "businesses") AS "found"`),
      );
      if (rows.found) {
        throw new Error(BUSINESS_COSTS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "business_costs"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "businesses"`);
  }
}
