import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

/**
 * Monthly check-in reminder emails (E30 PR3, 20 Dec 2026).
 *
 * - `check_in_reminder_consents`: one row per person, their opt-in (D12) with when they consented
 *   and to which wording version, or when and where they opted out (`settings` or `email_link`).
 *   `unsubscribe_token` is the email link's secret, 32 random bytes base64url, made on the first
 *   opt-in and kept after it, so a sent email's link keeps working (it can only turn reminders
 *   off), under a unique index.
 * - `check_in_reminder_sends`: one row per person and Europe/London month, claimed before the send
 *   and closed with an outcome (`sent`, `no_address`, `address_rejected`) after it, so nobody gets
 *   two reminders in a month. No address is stored.
 *
 * Both are deleted with the account and kept on a financial reset (USER_DATA_REGISTRY).
 */
export const CHECK_IN_REMINDERS_DOWN_REFUSAL =
  "check_in_reminder_consents or check_in_reminder_sends has rows; reverting would lose consent records and who was emailed";

export class AddCheckInReminders1797800200000 implements MigrationInterface {
  name = "AddCheckInReminders1797800200000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "check_in_reminder_consents" (
        "user_id" character varying NOT NULL,
        "opted_in" boolean NOT NULL DEFAULT false,
        "consented_at" timestamptz,
        "consent_version" text,
        "opted_out_at" timestamptz,
        "opt_out_source" text,
        "unsubscribe_token" text,
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_check_in_reminder_consents" PRIMARY KEY ("user_id"),
        CONSTRAINT "CHK_check_in_reminder_consents_source"
          CHECK ("opt_out_source" IN ('settings', 'email_link'))
      )
    `);
    await queryRunner.query(`
      CREATE UNIQUE INDEX IF NOT EXISTS "UQ_check_in_reminder_consents_token"
        ON "check_in_reminder_consents" ("unsubscribe_token")
    `);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "check_in_reminder_sends" (
        "user_id" character varying NOT NULL,
        "month" character(7) NOT NULL,
        "claimed_at" timestamptz NOT NULL DEFAULT now(),
        "sent_at" timestamptz,
        "outcome" text,
        CONSTRAINT "PK_check_in_reminder_sends" PRIMARY KEY ("user_id", "month"),
        CONSTRAINT "CHK_check_in_reminder_sends_month"
          CHECK ("month" ~ '^[0-9]{4}-(0[1-9]|1[0-2])$'),
        CONSTRAINT "CHK_check_in_reminder_sends_outcome"
          CHECK ("outcome" IN ('sent', 'no_address', 'address_rejected'))
      )
    `);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // Dropping either table would lose consent records or forget who was emailed this month. While
    // any row exists the revert is refused; the lock is taken before the check.
    for (const table of ["check_in_reminder_consents", "check_in_reminder_sends"]) {
      const present = parseFirstRow(
        "checkInReminders.down.table",
        z.object({ present: z.boolean() }),
        await queryRunner.query(`SELECT to_regclass('"${table}"') IS NOT NULL AS "present"`),
      );
      if (!present.present) {
        continue;
      }
      await queryRunner.query("SET LOCAL lock_timeout = '10s'");
      await queryRunner.query(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
      const rows = parseFirstRow(
        "checkInReminders.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "${table}") AS "found"`),
      );
      if (rows.found) {
        throw new Error(CHECK_IN_REMINDERS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query(`DROP TABLE IF EXISTS "check_in_reminder_sends"`);
    await queryRunner.query(`DROP INDEX IF EXISTS "UQ_check_in_reminder_consents_token"`);
    await queryRunner.query(`DROP TABLE IF EXISTS "check_in_reminder_consents"`);
  }
}
