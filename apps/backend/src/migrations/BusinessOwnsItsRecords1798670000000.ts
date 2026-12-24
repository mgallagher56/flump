import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * A cost and a payment belong to the business, not to a person (owner, 24 Dec 2026), so that a
 * business can have more than one person later. `user_id` goes from both tables. Whose they are is
 * read from the business, which keeps its owner. Nothing is lost: the old foreign keys made every
 * row's user the owner of its business, so `down` fills the column again from there. `up` counts
 * the rows where that is not so, and refuses unchanged if there is one.
 *
 * A payment's foreign key to its cost now covers the business, so it can never name another
 * business's cost.
 *
 * The code before this one reads and writes the column, so rolling back to it needs this migration
 * reverted first, from a build that has it. While a deploy swaps over, the old code fails in the
 * Business area, on receipt uploads, and on an account's export, reset or deletion. Their database
 * changes roll back, but a reset or deletion has by then asked the bank to end its connections, and
 * an export is in the audit log. Nobody but the owner has an account (24 Dec 2026).
 */
export const BUSINESS_OWNER_REFUSAL =
  "has rows whose user is not their business's owner; dropping user_id would lose whose they are";

export class BusinessOwnsItsRecords1798670000000 implements MigrationInterface {
  name = "BusinessOwnsItsRecords1798670000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    for (const table of ["business_costs", "business_payments"]) {
      await this.refuseOtherOwners(queryRunner, table);
    }
    await queryRunner.query(`
      ALTER TABLE "business_payments"
        DROP CONSTRAINT IF EXISTS "FK_business_payments_cost",
        DROP CONSTRAINT IF EXISTS "FK_business_payments_business"`);
    await queryRunner.query(
      `ALTER TABLE "business_costs" DROP CONSTRAINT IF EXISTS "FK_business_costs_business"`,
    );
    for (const index of [
      "IDX_business_payments_user",
      "IDX_business_payments_business",
      "IDX_business_payments_cost",
      "IDX_business_costs_user",
      "IDX_business_costs_business",
      "UQ_business_costs_id_user",
    ]) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${index}"`);
    }
    await queryRunner.query(`ALTER TABLE "business_payments" DROP COLUMN IF EXISTS "user_id"`);
    await queryRunner.query(`ALTER TABLE "business_costs" DROP COLUMN IF EXISTS "user_id"`);
    await queryRunner.query(
      `ALTER TABLE "businesses" DROP CONSTRAINT IF EXISTS "UQ_businesses_id_user"`,
    );

    await queryRunner.query(
      `CREATE INDEX "IDX_business_costs_business" ON "business_costs" ("business_id")`,
    );
    // What a payment's foreign key to its cost points at.
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_business_costs_id_business" ON "business_costs" ("id", "business_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_business_payments_business" ON "business_payments" ("business_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_business_payments_cost" ON "business_payments" ("cost_id", "business_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "business_costs"
        ADD CONSTRAINT "FK_business_costs_business" FOREIGN KEY ("business_id")
          REFERENCES "businesses" ("id") ON DELETE CASCADE`);
    await queryRunner.query(`
      ALTER TABLE "business_payments"
        ADD CONSTRAINT "FK_business_payments_business" FOREIGN KEY ("business_id")
          REFERENCES "businesses" ("id") ON DELETE CASCADE,
        ADD CONSTRAINT "FK_business_payments_cost" FOREIGN KEY ("cost_id", "business_id")
          REFERENCES "business_costs" ("id", "business_id") ON DELETE SET NULL ("cost_id")`);
  }

  /** Locked before the count, so nothing is written between it and the drop. */
  private async refuseOtherOwners(queryRunner: QueryRunner, table: string): Promise<void> {
    await queryRunner.query(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
    const column = parseFirstRow(
      "businessOwnsItsRecords.up.column",
      z.object({ present: z.boolean() }),
      await queryRunner.query(
        `SELECT EXISTS (SELECT 1 FROM information_schema.columns
           WHERE "table_schema" = current_schema() AND "table_name" = $1
             AND "column_name" = 'user_id') AS "present"`,
        [table],
      ),
    );
    // Gone already on a second run, and on a database built from the entities.
    if (!column.present) {
      return;
    }
    const { n } = parseFirstRow(
      "businessOwnsItsRecords.up.rows",
      z.object({ n: z.number() }),
      await queryRunner.query(
        `SELECT count(*)::int AS "n" FROM "${table}" AS "row"
         LEFT JOIN "businesses" AS "business" ON "business"."id" = "row"."business_id"
         WHERE "row"."user_id" IS DISTINCT FROM "business"."user_id"`,
      ),
    );
    if (n > 0) {
      throw new Error(`${table} ${BUSINESS_OWNER_REFUSAL}`);
    }
  }

  /** The columns, indexes and foreign keys as they were, filled from each row's business. */
  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      ALTER TABLE "business_payments"
        DROP CONSTRAINT IF EXISTS "FK_business_payments_cost",
        DROP CONSTRAINT IF EXISTS "FK_business_payments_business"`);
    await queryRunner.query(
      `ALTER TABLE "business_costs" DROP CONSTRAINT IF EXISTS "FK_business_costs_business"`,
    );
    for (const index of [
      "IDX_business_payments_business",
      "IDX_business_payments_cost",
      "IDX_business_costs_business",
      "UQ_business_costs_id_business",
    ]) {
      await queryRunner.query(`DROP INDEX IF EXISTS "${index}"`);
    }
    for (const table of ["business_costs", "business_payments"]) {
      await queryRunner.query(
        `ALTER TABLE "${table}" ADD COLUMN IF NOT EXISTS "user_id" character varying`,
      );
      await queryRunner.query(`
        UPDATE "${table}" AS "row" SET "user_id" = "business"."user_id"
        FROM "businesses" AS "business" WHERE "business"."id" = "row"."business_id"`);
      await queryRunner.query(`ALTER TABLE "${table}" ALTER COLUMN "user_id" SET NOT NULL`);
      await queryRunner.query(`CREATE INDEX "IDX_${table}_user" ON "${table}" ("user_id")`);
      await queryRunner.query(
        `CREATE INDEX "IDX_${table}_business" ON "${table}" ("business_id", "user_id")`,
      );
    }
    await queryRunner.query(
      `CREATE UNIQUE INDEX "UQ_business_costs_id_user" ON "business_costs" ("id", "user_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX "IDX_business_payments_cost" ON "business_payments" ("cost_id", "user_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "businesses"
        DROP CONSTRAINT IF EXISTS "UQ_businesses_id_user",
        ADD CONSTRAINT "UQ_businesses_id_user" UNIQUE ("id", "user_id")`);
    await queryRunner.query(`
      ALTER TABLE "business_costs"
        ADD CONSTRAINT "FK_business_costs_business" FOREIGN KEY ("business_id", "user_id")
          REFERENCES "businesses" ("id", "user_id") ON DELETE CASCADE`);
    await queryRunner.query(`
      ALTER TABLE "business_payments"
        ADD CONSTRAINT "FK_business_payments_business" FOREIGN KEY ("business_id", "user_id")
          REFERENCES "businesses" ("id", "user_id") ON DELETE CASCADE,
        ADD CONSTRAINT "FK_business_payments_cost" FOREIGN KEY ("cost_id", "user_id")
          REFERENCES "business_costs" ("id", "user_id") ON DELETE SET NULL ("cost_id")`);
  }
}
