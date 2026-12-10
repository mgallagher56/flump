import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The display names connect wrote, frozen as they stood on 9 Dec 2026 (the lookup that was
 * `INSTITUTION_NAMES` in finance.service.ts). Never change it: it states what this migration
 * checks and restores. The live lookup is institutionDisplayName in modules/banking.
 */
export const FROZEN_INSTITUTION_NAMES: ReadonlyArray<readonly [id: string, name: string]> = [
  ["starling", "Starling Bank"],
  ["monzo", "Monzo Bank"],
  ["trading212", "Trading 212"],
  ["hsbc", "HSBC Bank"],
  ["barclays", "Barclays"],
  ["revolut", "Revolut"],
  ["santander", "Santander"],
  ["natwest", "NatWest"],
  ["lloyds", "Lloyds Bank"],
  ["chase", "Chase"],
];

/**
 * The names demo mode wrote until "remove dummy data and enable real bank connections" (10 Nov
 * 2026), frozen from that code: for a bank with no OAuth credentials, connect saved a demo row
 * named from this list by the exact id, else FROZEN_DEMO_FALLBACK_NAME. Staging still held three
 * such rows on 10 Dec 2026 (no tokens, status error), up() refused them and the backend could not
 * start. A demo name is a fixed function of the id, like the list above, so dropping it loses
 * nothing a person typed. Never change it.
 */
export const FROZEN_DEMO_INSTITUTION_NAMES: ReadonlyArray<readonly [id: string, name: string]> = [
  ["hsbc", "HSBC Bank"],
  ["barclays", "Barclays Bank"],
  ["monzo", "Monzo Bank (Demo)"],
  ["revolut", "Revolut (Demo)"],
  ["chase", "Chase (Demo)"],
  ["fidelity", "Fidelity Investments (Demo)"],
  ["vanguard", "Vanguard (Demo)"],
  ["starling", "Starling Bank (Demo)"],
];

/** Demo mode's name for an id not in its list. */
export const FROZEN_DEMO_FALLBACK_NAME = "External Bank (Demo)";

/** The connect-time rule in SQL over `c`, joined to the frozen list as `k`. */
const EXPECTED_NAME = `COALESCE(k."name", c."institution_id")`;

/** The demo-mode rule in SQL over `c`, joined to the frozen demo list as `d` by the exact id. */
const DEMO_NAME = `COALESCE(d."name", '${FROZEN_DEMO_FALLBACK_NAME}')`;

/** A VALUES list of id and name pairs, numbering its parameters after the first `offset`. */
const valuesOf = (list: ReadonlyArray<readonly [string, string]>, offset = 0) => ({
  sql: list.map((_, i) => `($${offset + i * 2 + 1}, $${offset + i * 2 + 2})`).join(", "),
  params: list.flat(),
});

const frozenValues = () => valuesOf(FROZEN_INSTITUTION_NAMES);

/** The row of up()'s check; the column probe reads only how many rows came back. */
interface CountRow {
  total?: number;
  differ?: number;
}

/** The part of the query runner this migration uses. */
interface SqlRunner {
  query(sql: string, params?: Array<unknown>): Promise<ReadonlyArray<CountRow>>;
}

const hasColumn = async (sql: SqlRunner): Promise<boolean> => {
  const rows = await sql.query(
    `SELECT 1 FROM information_schema.columns
     WHERE table_schema = current_schema() AND table_name = 'bank_connections' AND column_name = 'institution_name'`,
  );
  return rows.length > 0;
};

/**
 * E36 decision D2 (owner, 9 Dec 2026): drops `bank_connections.institution_name`. The name is a
 * fixed lookup from `institution_id` (in clear and unique-indexed per user), so storing it adds
 * nothing; the API and the export derive it.
 *
 * up() first compares every row's stored name with what connect would have written from the frozen
 * list (the known name of the lowercase id, else the id itself, which is what the API now shows),
 * or with what demo mode wrote before 10 Nov 2026 (FROZEN_DEMO_INSTITUTION_NAMES).
 * Connect once wrote "External Bank" for an unknown id connected by token; the API would show the
 * id for such a row, so it counts as differing and the migration refuses. If any row differs, the stored name carries something the lookup cannot give back, so it
 * refuses with counts only (never a name) and changes nothing. down() re-adds the column and fills
 * it by the current rule, so up then down returns every row that up accepted, except that a demo row
 * comes back with its current name (the demo label is not restored). Both are idempotent.
 */
export class DropBankConnectionInstitutionName1795790000000 implements MigrationInterface {
  name = "DropBankConnectionInstitutionName1795790000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const sql: SqlRunner = queryRunner;
    if (!(await hasColumn(sql))) {
      return;
    }
    const values = frozenValues();
    const demo = valuesOf(FROZEN_DEMO_INSTITUTION_NAMES, values.params.length);
    const rows = await sql.query(
      `SELECT count(*)::int AS "total",
              count(*) FILTER (
                WHERE c."institution_name" IS DISTINCT FROM ${EXPECTED_NAME}
                  AND c."institution_name" IS DISTINCT FROM ${DEMO_NAME}
              )::int AS "differ"
       FROM "bank_connections" c
       LEFT JOIN (VALUES ${values.sql}) AS k("id", "name") ON k."id" = lower(c."institution_id")
       LEFT JOIN (VALUES ${demo.sql}) AS d("id", "name") ON d."id" = c."institution_id"`,
      [...values.params, ...demo.params],
    );
    const total = Number(rows[0]?.total ?? 0);
    const differ = Number(rows[0]?.differ ?? 0);
    if (differ > 0) {
      throw new Error(
        `DropBankConnectionInstitutionName up refused: ${differ} of ${total} bank_connections rows store an institution_name the lookup from institution_id does not give back. Nothing was changed.`,
      );
    }
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`ALTER TABLE "bank_connections" DROP COLUMN "institution_name"`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `ALTER TABLE "bank_connections" ADD COLUMN IF NOT EXISTS "institution_name" character varying`,
    );
    const values = frozenValues();
    await queryRunner.query(
      `UPDATE "bank_connections" c SET "institution_name" = ${EXPECTED_NAME}
       FROM "bank_connections" c2
       LEFT JOIN (VALUES ${values.sql}) AS k("id", "name") ON k."id" = lower(c2."institution_id")
       WHERE c2."id" = c."id" AND c."institution_name" IS NULL`,
      values.params,
    );
    await queryRunner.query(
      `ALTER TABLE "bank_connections" ALTER COLUMN "institution_name" SET NOT NULL`,
    );
  }
}
