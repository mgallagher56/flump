import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Split costs (owner, 22 Dec 2026): a group of people sharing costs. `split_groups` holds the
 * group, `split_people` who is in it (`member_user_id` only for someone with a Flump account there),
 * `split_costs` and `split_cost_parts` what was paid and each person's part, `split_payments` who
 * paid whom back, and `split_activity` what was changed. Deleting a group deletes all of it.
 * Account deletion clears the person's own name and link (modules/privacy/split-costs-leave.ts).
 */
export const SPLIT_COSTS_DOWN_REFUSAL =
  "split_groups has rows; reverting would delete the costs people share";

const TABLES = [
  "split_activity",
  "split_payments",
  "split_cost_parts",
  "split_costs",
  "split_people",
  "split_groups",
] as const;

export class AddSplitCosts1798010000000 implements MigrationInterface {
  name = "AddSplitCosts1798010000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "split_groups" (
        "id" uuid NOT NULL,
        "name" text NOT NULL,
        "currency" character varying(3) NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        "last_used_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_split_groups_id" PRIMARY KEY ("id")
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "split_people" (
        "id" uuid NOT NULL,
        "group_id" uuid NOT NULL,
        "member_user_id" character varying,
        "name" text,
        "has_left" boolean NOT NULL DEFAULT false,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_split_people_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_split_people_group" FOREIGN KEY ("group_id")
          REFERENCES "split_groups" ("id") ON DELETE CASCADE
      )
    `);
    // The foreign keys to split_people from costs, parts and payments have no ON DELETE: a person
    // in a cost cannot be removed. They are checked at commit, because deleting a whole group
    // removes its people and its costs in separate steps and the first would fail on the second.
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "split_costs" (
        "id" uuid NOT NULL,
        "group_id" uuid NOT NULL,
        "what" text NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "paid_by_id" uuid NOT NULL,
        "spent_on" date NOT NULL,
        "method" character varying(10) NOT NULL,
        "original_amount" numeric(12,2),
        "original_currency" character varying(3),
        "rate" numeric(16,6),
        "added_by_id" uuid,
        "deleted_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_split_costs_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_split_costs_amount" CHECK ("amount" > 0),
        CONSTRAINT "CHK_split_costs_original" CHECK (
          ("original_amount" IS NULL) = ("original_currency" IS NULL)
          AND ("rate" IS NULL OR "original_amount" IS NOT NULL)
        ),
        CONSTRAINT "FK_split_costs_group" FOREIGN KEY ("group_id")
          REFERENCES "split_groups" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_split_costs_paid_by" FOREIGN KEY ("paid_by_id")
          REFERENCES "split_people" ("id") DEFERRABLE INITIALLY DEFERRED,
        CONSTRAINT "FK_split_costs_added_by" FOREIGN KEY ("added_by_id")
          REFERENCES "split_people" ("id") ON DELETE SET NULL
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "split_cost_parts" (
        "cost_id" uuid NOT NULL,
        "person_id" uuid NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "shares" integer,
        CONSTRAINT "PK_split_cost_parts" PRIMARY KEY ("cost_id", "person_id"),
        CONSTRAINT "CHK_split_cost_parts_bounds"
          CHECK ("amount" >= 0 AND ("shares" IS NULL OR "shares" > 0)),
        CONSTRAINT "FK_split_cost_parts_cost" FOREIGN KEY ("cost_id")
          REFERENCES "split_costs" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_split_cost_parts_person" FOREIGN KEY ("person_id")
          REFERENCES "split_people" ("id") DEFERRABLE INITIALLY DEFERRED
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "split_payments" (
        "id" uuid NOT NULL,
        "group_id" uuid NOT NULL,
        "from_id" uuid NOT NULL,
        "to_id" uuid NOT NULL,
        "amount" numeric(12,2) NOT NULL,
        "paid_on" date NOT NULL,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_split_payments_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_split_payments_bounds" CHECK ("amount" > 0 AND "from_id" <> "to_id"),
        CONSTRAINT "FK_split_payments_group" FOREIGN KEY ("group_id")
          REFERENCES "split_groups" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_split_payments_from" FOREIGN KEY ("from_id")
          REFERENCES "split_people" ("id") DEFERRABLE INITIALLY DEFERRED,
        CONSTRAINT "FK_split_payments_to" FOREIGN KEY ("to_id")
          REFERENCES "split_people" ("id") DEFERRABLE INITIALLY DEFERRED
      )
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "split_activity" (
        "id" uuid NOT NULL DEFAULT gen_random_uuid(),
        "group_id" uuid NOT NULL,
        "kind" character varying(20) NOT NULL,
        "by_id" uuid,
        "cost_id" uuid,
        "person_id" uuid,
        "what" text,
        "amount" numeric(12,2),
        "changed" jsonb NOT NULL DEFAULT '[]',
        "created_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_split_activity_id" PRIMARY KEY ("id"),
        CONSTRAINT "FK_split_activity_group" FOREIGN KEY ("group_id")
          REFERENCES "split_groups" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_split_activity_by" FOREIGN KEY ("by_id")
          REFERENCES "split_people" ("id") ON DELETE SET NULL,
        CONSTRAINT "FK_split_activity_cost" FOREIGN KEY ("cost_id")
          REFERENCES "split_costs" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_split_activity_person" FOREIGN KEY ("person_id")
          REFERENCES "split_people" ("id") ON DELETE SET NULL
      )
    `);
    // One place per account in a group; the caller's groups and erasure go by user.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_split_people_user_group" ON "split_people" ("member_user_id", "group_id")`,
    );
    for (const [name, table, columns] of [
      ["IDX_split_people_group", "split_people", `"group_id"`],
      ["IDX_split_costs_group", "split_costs", `"group_id"`],
      ["IDX_split_costs_paid_by", "split_costs", `"paid_by_id"`],
      ["IDX_split_costs_added_by", "split_costs", `"added_by_id"`],
      ["IDX_split_cost_parts_person", "split_cost_parts", `"person_id"`],
      ["IDX_split_payments_group", "split_payments", `"group_id"`],
      ["IDX_split_payments_from", "split_payments", `"from_id"`],
      ["IDX_split_payments_to", "split_payments", `"to_id"`],
      ["IDX_split_activity_group_created", "split_activity", `"group_id", "created_at"`],
      ["IDX_split_activity_by", "split_activity", `"by_id"`],
      ["IDX_split_activity_cost", "split_activity", `"cost_id"`],
      ["IDX_split_activity_person", "split_activity", `"person_id"`],
    ] as const) {
      await queryRunner.query(`CREATE INDEX IF NOT EXISTS "${name}" ON "${table}" (${columns})`);
    }
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Refused unchanged while any group exists; the lock is taken first, so none is added between.
    const table = parseFirstRow(
      "splitCosts.down.table",
      z.object({ present: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"split_groups"') IS NOT NULL AS "present"`),
    );
    if (table.present) {
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "split_groups" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "splitCosts.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "split_groups") AS "found"`),
      );
      if (rows.found) {
        throw new Error(SPLIT_COSTS_DOWN_REFUSAL);
      }
    }
    for (const name of TABLES) {
      await queryRunner.query(`DROP TABLE IF EXISTS "${name}"`);
    }
  }
}
