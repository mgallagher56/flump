import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * The household's shared budget (E34 C5, behind the household switch). Additive only; no figure
 * changes.
 * - `household_shared_budget_entries`: one row for each budget line its owner shares with their
 *   household, the same shape as `household_shared_accounts`. `user_id` is the line's owner (the
 *   person who shared it), never the other member.
 *   FK_household_shared_budget_entries_household: households(id) ON DELETE CASCADE, so closing the
 *   household (leaving or erasure, which delete it) removes every share, and a later household
 *   starts with nothing shared (G8, H7).
 *   FK_household_shared_budget_entries_entry: budget_entries(id) ON DELETE CASCADE, so deleting a
 *   line (or a reset or erasure, which delete lines) removes its share.
 * - `household_members.shares_housing_line boolean NOT NULL DEFAULT false`: whether this person
 *   shares the housing line Budget adds from their saved rent or mortgage, which has no row of its
 *   own to share. Off for everyone (G2). It goes with the member row.
 * - `TRG_budget_entries_stop_sharing`: a line that becomes income, or is linked to the saved rent or
 *   mortgage (shared by the switch above, not by its own id), loses its share in the same statement,
 *   whichever path wrote it. Without it the share would lie unseen and come back with a later edit.
 * The constant default makes the column add metadata-only (no table rewrite).
 */
const TABLE = "household_shared_budget_entries";
const COLUMN = "shares_housing_line";
const TRIGGER = "TRG_budget_entries_stop_sharing";
const TRIGGER_FUNCTION = "budget_entries_stop_sharing";
const DOWN_REFUSAL = "household budget lines are shared; reverting would unshare them";

export class AddHouseholdSharedBudget1798481000000 implements MigrationInterface {
  name = "AddHouseholdSharedBudget1798481000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "${TABLE}" (
        "household_id" uuid NOT NULL,
        "budget_entry_id" uuid NOT NULL,
        "user_id" character varying NOT NULL,
        CONSTRAINT "PK_household_shared_budget_entries" PRIMARY KEY ("household_id", "budget_entry_id"),
        CONSTRAINT "FK_household_shared_budget_entries_household" FOREIGN KEY ("household_id")
          REFERENCES "households" ("id") ON DELETE CASCADE,
        CONSTRAINT "FK_household_shared_budget_entries_entry" FOREIGN KEY ("budget_entry_id")
          REFERENCES "budget_entries" ("id") ON DELETE CASCADE
      )
    `);
    // The budget line cascade and the erasure sweep (by user_id) each read through an index.
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_household_shared_budget_entries_entry_id"
       ON "${TABLE}" ("budget_entry_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_household_shared_budget_entries_user_id"
       ON "${TABLE}" ("user_id")`,
    );
    await queryRunner.query(
      `ALTER TABLE "household_members" ADD COLUMN IF NOT EXISTS "${COLUMN}" boolean NOT NULL DEFAULT false`,
    );
    await queryRunner.query(
      `CREATE OR REPLACE FUNCTION "${TRIGGER_FUNCTION}"() RETURNS trigger
         LANGUAGE plpgsql AS $$
       BEGIN
         DELETE FROM "${TABLE}" WHERE "budget_entry_id" = NEW."id";
         RETURN NULL;
       END;
       $$`,
    );
    await queryRunner.query(`DROP TRIGGER IF EXISTS "${TRIGGER}" ON "budget_entries"`);
    await queryRunner.query(
      `CREATE TRIGGER "${TRIGGER}" AFTER UPDATE ON "budget_entries"
         FOR EACH ROW
         WHEN ((NEW."is_income" AND NOT OLD."is_income")
           OR (NEW."link_kind" = 'housing' AND OLD."link_kind" IS DISTINCT FROM 'housing'))
         EXECUTE FUNCTION "${TRIGGER_FUNCTION}"()`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping either would unshare someone's lines without them asking. While anything is shared
    // the revert is refused unchanged. Both tables are locked before the check, so nothing can be
    // shared between the check and the drop.
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    const present = parseFirstRow(
      "householdSharedBudget.down.present",
      z.object({ table: z.boolean(), column: z.boolean() }),
      await queryRunner.query(
        `SELECT to_regclass('"${TABLE}"') IS NOT NULL AS "table",
                EXISTS (SELECT 1 FROM information_schema.columns
                        WHERE table_schema = current_schema() AND table_name = 'household_members'
                          AND column_name = $1) AS "column"`,
        [COLUMN],
      ),
    );
    const found = z.object({ found: z.boolean() });
    // In the order live writes reach them (a household or a line first, its shares after), so a
    // write in flight finishes before this rather than each waiting for the other.
    await queryRunner.query(`LOCK TABLE "households" IN SHARE ROW EXCLUSIVE MODE`);
    await queryRunner.query(`LOCK TABLE "budget_entries" IN ACCESS EXCLUSIVE MODE`);
    if (present.column) {
      await queryRunner.query(`LOCK TABLE "household_members" IN ACCESS EXCLUSIVE MODE`);
      const members = parseFirstRow(
        "householdSharedBudget.down.members",
        found,
        await queryRunner.query(
          `SELECT EXISTS (SELECT 1 FROM "household_members" WHERE "${COLUMN}") AS "found"`,
        ),
      );
      if (members.found) {
        throw new Error(DOWN_REFUSAL);
      }
    }
    if (present.table) {
      await queryRunner.query(`LOCK TABLE "${TABLE}" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "householdSharedBudget.down.rows",
        found,
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "${TABLE}") AS "found"`),
      );
      if (rows.found) {
        throw new Error(DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TRIGGER IF EXISTS "${TRIGGER}" ON "budget_entries"`);
    await queryRunner.query(`DROP FUNCTION IF EXISTS "${TRIGGER_FUNCTION}"()`);
    await queryRunner.query(`ALTER TABLE "household_members" DROP COLUMN IF EXISTS "${COLUMN}"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "${TABLE}"`);
  }
}
