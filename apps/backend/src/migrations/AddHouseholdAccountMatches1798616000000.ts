import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The household's shared check-in (E34 C5, behind the household switch). Additive only; no figure
 * changes.
 * - `household_shared_accounts.share_ref uuid`: a random reference for each shared account, so the
 *   other member can match an account of their own to it without being sent its id. The random
 *   default rewrites the table, which holds a few rows a household and only while the switch is on.
 * - `household_account_matches`: one row for each of a person's own joint accounts that they matched.
 *   `user_id` is the person who made the match.
 *   FK_household_account_matches_account: accounts(id) ON DELETE CASCADE, so deleting the person's
 *   own account (or a reset or erasure) removes the match.
 *   FK_household_account_matches_share: household_shared_accounts(share_ref) ON DELETE CASCADE, so
 *   the other member stopping sharing, deleting the account, or the household closing removes it
 *   (G5). Sharing again makes a new reference, so an old match never comes back.
 * - `TRG_accounts_hold_household`: a member's account delete holds their household's row before its
 *   cascades run. Each member's delete reaches the other's match through the share, so two members
 *   deleting matched accounts at the same moment would otherwise each wait for the other. It is a
 *   trigger because accounts are deleted from several modules. FOR NO KEY UPDATE conflicts with
 *   itself and with leaving, not with the KEY SHARE that a share or a match takes.
 */
const SHARES = "household_shared_accounts";
const COLUMN = "share_ref";
const TABLE = "household_account_matches";
const TRIGGER = "TRG_accounts_hold_household";
const TRIGGER_FUNCTION = "accounts_hold_household";
const DOWN_REFUSAL = "household accounts are matched; reverting would lose the matches";

export class AddHouseholdAccountMatches1798616000000 implements MigrationInterface {
  name = "AddHouseholdAccountMatches1798616000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    // The household, then accounts, as an erasure or an account delete reaches them, so neither
    // waits for the other.
    await queryRunner.query(`LOCK TABLE "households" IN SHARE ROW EXCLUSIVE MODE`);
    await queryRunner.query(`LOCK TABLE "accounts" IN SHARE ROW EXCLUSIVE MODE`);
    await queryRunner.query(
      `ALTER TABLE "${SHARES}" ADD COLUMN IF NOT EXISTS "${COLUMN}" uuid NOT NULL DEFAULT gen_random_uuid()`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_household_shared_accounts_share_ref"
       ON "${SHARES}" ("${COLUMN}")`,
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "${TABLE}" (
        "account_id" uuid NOT NULL,
        "user_id" character varying NOT NULL,
        "share_ref" uuid NOT NULL,
        CONSTRAINT "PK_household_account_matches" PRIMARY KEY ("account_id"),
        CONSTRAINT "FK_household_account_matches_account" FOREIGN KEY ("account_id")
          REFERENCES "accounts" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_household_account_matches_share" FOREIGN KEY ("share_ref")
          REFERENCES "${SHARES}" ("${COLUMN}") ON DELETE CASCADE
      )
    `);
    // The share's cascade and the erasure sweep (by user_id) each read through an index.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_household_account_matches_share_ref" ON "${TABLE}" ("share_ref")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_household_account_matches_user_id" ON "${TABLE}" ("user_id")`,
    );
    await queryRunner.query(
      `CREATE OR REPLACE FUNCTION "${TRIGGER_FUNCTION}"() RETURNS trigger
         LANGUAGE plpgsql AS $$
       BEGIN
         PERFORM 1 FROM "households" h
         JOIN "household_members" m ON m."household_id" = h."id"
         WHERE m."user_id" = OLD."user_id"
         FOR NO KEY UPDATE OF h;
         RETURN OLD;
       END;
       $$`,
    );
    await queryRunner.query(`DROP TRIGGER IF EXISTS "${TRIGGER}" ON "accounts"`);
    await queryRunner.query(
      `CREATE TRIGGER "${TRIGGER}" BEFORE DELETE ON "accounts"
         FOR EACH ROW EXECUTE FUNCTION "${TRIGGER_FUNCTION}"()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // A match is the person's own choice, so while there is one the revert is refused unchanged.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    // In the order live writes reach them (a household, an account, its share, then the match), so
    // a write in flight finishes before this rather than each waiting for the other. A household read
    // names the shares first, so the two can still meet: Postgres then stops one of them and nothing
    // is left half done. Revert with the household switch off, or run it again.
    await queryRunner.query(`LOCK TABLE "households" IN SHARE ROW EXCLUSIVE MODE`);
    await queryRunner.query(`LOCK TABLE "accounts" IN ACCESS EXCLUSIVE MODE`);
    await queryRunner.query(`LOCK TABLE "${SHARES}" IN ACCESS EXCLUSIVE MODE`);
    const present = parseFirstRow(
      "householdAccountMatches.down.present",
      z.object({ table: z.boolean() }),
      await queryRunner.query(`SELECT to_regclass('"${TABLE}"') IS NOT NULL AS "table"`),
    );
    if (present.table) {
      await queryRunner.query(`LOCK TABLE "${TABLE}" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "householdAccountMatches.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "${TABLE}") AS "found"`),
      );
      if (rows.found) {
        throw new Error(DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TRIGGER IF EXISTS "${TRIGGER}" ON "accounts"`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS "${TRIGGER_FUNCTION}"()`);
    await queryRunner.query(`DROP TABLE IF EXISTS "${TABLE}"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_household_shared_accounts_share_ref"`);
    await queryRunner.query(`ALTER TABLE "${SHARES}" DROP COLUMN IF EXISTS "${COLUMN}"`);
  }
}
