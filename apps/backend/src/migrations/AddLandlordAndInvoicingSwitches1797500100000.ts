import { Logger } from "@nestjs/common";
import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow, parseRows } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Two new section switches in `user_profiles.enabled_pages` (Marc, 16 Dec 2026): `invoicing`
 * alone now decides whether Work log and invoicing shows (it used to follow the main work being
 * self-employed), and `landlord` decides whether the forms offer to add buy to let. Both are
 * opt-in, so without this the people already using those parts would lose them. Turned on once:
 *
 * - `invoicing` for a profile whose main work is self-employed, or that has Self Assessment on;
 * - `landlord` for a profile that says it has rental income, or holds a buy to let mortgage or a
 *   property let out (`account_subtype` btl_mortgage or rental; names are encrypted, so the
 *   name fallback the apps use cannot run here).
 *
 * A list that stands for the defaults is written out first, so appending a key never turns the
 * default pages off: NULL is the API's default list (no debt, `profile-view.ts`), and an empty
 * string, or a list of only retired keys (`forecast`, which the API drops on read), is the apps'
 * default list (with debt, `DEFAULT_ENABLED_PAGES`). A list that already holds the key is left as
 * it is, and `updated_at` moves on, so a tab holding the old version is told its copy changed
 * (If-Match) rather than saving over the new key.
 *
 * Then each profile that has finished set-up has the intros of the sections it already has on
 * (tax, mortgage, landlord, invoicing, read from the list after the carry-over, a list standing
 * for the defaults holding mortgage) marked as seen, so nobody is told "New to you" about a page
 * they already use. A profile still in set-up keeps its intros to see.
 *
 * Runs once: after taking the migration lock it re-checks whether another instance has already
 * recorded it, since a second run would turn back on a switch someone has turned off since. Logs
 * counts only, never ids or values.
 */
const LIST = `string_to_array(COALESCE("enabled_pages", ''), ',')`;

/**
 * The stored list as the keys it stands for: NULL is the API's default list; an empty list, or
 * one of only retired keys, is the apps' default list.
 */
const EFFECTIVE = `CASE
      WHEN "enabled_pages" IS NULL THEN 'accounts,budget,savings,pension,mortgage'
      WHEN array_remove(array_remove(string_to_array("enabled_pages", ','), ''), 'forecast') = '{}' THEN 'accounts,budget,debt,savings,pension,mortgage'
      ELSE "enabled_pages"
    END`;

/** The stored list with `key` appended, a list standing for the defaults written out first. */
const appended = (key: string) => `${EFFECTIVE} || ',${key}'`;

export const TURN_ON_INVOICING_SQL = `WITH changed AS (
  UPDATE "user_profiles"
  SET "enabled_pages" = ${appended("invoicing")}, "updated_at" = now()
  WHERE ("employment_type" = 'self-employed' OR 'tax' = ANY(${LIST}))
    AND NOT ('invoicing' = ANY(${LIST}))
  RETURNING 1
)
SELECT count(*)::int AS changed FROM changed`;

export const TURN_ON_LANDLORD_SQL = `WITH changed AS (
  UPDATE "user_profiles" p
  SET "enabled_pages" = ${appended("landlord")}, "updated_at" = now()
  WHERE (
      p."has_rental_income" = true
      OR EXISTS (
        SELECT 1 FROM "accounts" a
        WHERE a."user_id" = p."user_id" AND a."account_subtype" IN ('btl_mortgage', 'rental')
      )
    )
    AND NOT ('landlord' = ANY(${LIST}))
  RETURNING 1
)
SELECT count(*)::int AS changed FROM changed`;

/** The section switches with a first-visit intro, in the switches' order. */
const SWITCHES = `unnest(ARRAY['tax', 'mortgage', 'landlord', 'invoicing']) WITH ORDINALITY AS s("key", "n")`;
/** The switches on for this profile whose intro it has not seen. */
const UNSEEN_ON = `FROM ${SWITCHES}
      WHERE s."key" = ANY(string_to_array(${EFFECTIVE}, ','))
        AND NOT (s."key" = ANY(p."intros_seen"))`;

export const MARK_INTROS_SEEN_SQL = `WITH changed AS (
  UPDATE "user_profiles" p
  SET "intros_seen" = p."intros_seen" || ARRAY(SELECT s."key" ${UNSEEN_ON} ORDER BY s."n"),
    "updated_at" = now()
  WHERE p."onboarding_completed" = true
    AND EXISTS (SELECT 1 ${UNSEEN_ON})
  RETURNING 1
)
SELECT count(*)::int AS changed FROM changed`;

export class AddLandlordAndInvoicingSwitches1797500100000 implements MigrationInterface {
  name = "AddLandlordAndInvoicingSwitches1797500100000";

  private readonly logger = new Logger("AddLandlordAndInvoicingSwitches");

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");

    const tableName = queryRunner.connection.options.migrationsTableName ?? "migrations";
    if (await queryRunner.hasTable(tableName)) {
      const escaped = queryRunner.connection.driver.escape(tableName);
      const recorded = parseRows(
        "landlordInvoicing.recorded",
        z.object({}),
        await queryRunner.query(`SELECT 1 FROM ${escaped} WHERE "name" = $1`, [this.name]),
      );
      if (recorded.length > 0) {
        this.logger.log("skipped: already ran once");
        return;
      }
    }

    const count = z.object({ changed: z.number() });
    const invoicing = parseFirstRow(
      "landlordInvoicing.invoicing",
      count,
      await queryRunner.query(TURN_ON_INVOICING_SQL),
    );
    const landlord = parseFirstRow(
      "landlordInvoicing.landlord",
      count,
      await queryRunner.query(TURN_ON_LANDLORD_SQL),
    );
    // After the carry-over, so the switches it turned on count as already in use.
    const intros = parseFirstRow(
      "landlordInvoicing.introsSeen",
      count,
      await queryRunner.query(MARK_INTROS_SEEN_SQL),
    );
    this.logger.log(
      `turned on invoicing for ${invoicing.changed} profiles and landlord for ${landlord.changed}; marked intros seen for ${intros.changed}`,
    );
  }

  /**
   * Deliberately removes nothing. A key this migration added cannot be told apart from the same
   * key the person turned on themselves since (the tour, Settings or set-up all write it), so
   * taking it out could turn off a section someone chose. Left on, the apps before this release
   * ignore both keys, and the lists written out from the defaults read the same as before. The
   * intros marked seen stay seen for the same reason: the person may have seen them since.
   */
  public async down(_queryRunner: QueryRunner): Promise<void> {}
}
