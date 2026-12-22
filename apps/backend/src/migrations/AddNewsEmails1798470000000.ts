import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

export const NEWS_EMAILS_DOWN_REFUSAL =
  "news_subscriptions or resend_contact_deletions has rows; reverting would lose consent records and leave people on the list at Resend";

const TRIGGER = "TRG_news_subscriptions_queue_contact_deletion";
const FUNCTION = "flump_queue_resend_contact_deletion";

/**
 * News and offers by email (22 Dec 2026). Two new, empty tables:
 *
 * - `news_subscriptions`: one row per person who has ever joined, with their consent, when they
 *   left, and Resend's contact id. No address: a website sign-up has a keyed one-way code of it.
 * - `resend_contact_deletions`: contacts to delete at Resend. An AFTER DELETE trigger on the first
 *   table fills it, as `billing_customers` does for Stripe, so no path that deletes a row (account
 *   deletion, the 12-month purge) can forget the person's address at Resend.
 */
export class AddNewsEmails1798470000000 implements MigrationInterface {
  name = "AddNewsEmails1798470000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "news_subscriptions" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" character varying,
        "contact_id" character varying(64),
        "address_code" character varying(64),
        "subscribed" boolean NOT NULL,
        "consented_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "consent_version" character varying(64) NOT NULL,
        "source" character varying(16) NOT NULL,
        "unsubscribed_at" TIMESTAMP WITH TIME ZONE,
        "unsubscribe_source" character varying(16),
        "sync_due_at" TIMESTAMP WITH TIME ZONE,
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_news_subscriptions" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_news_subscriptions_source"
          CHECK ("source" IN ('sign_up', 'settings', 'site')),
        CONSTRAINT "CHK_news_subscriptions_unsubscribe_source"
          CHECK ("unsubscribe_source" IN ('settings', 'resend')),
        CONSTRAINT "CHK_news_subscriptions_address_code"
          CHECK ("address_code" IS NULL OR "user_id" IS NULL),
        CONSTRAINT "CHK_news_subscriptions_left"
          CHECK ("subscribed" = ("unsubscribed_at" IS NULL)
            AND "subscribed" = ("unsubscribe_source" IS NULL))
      )`);
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_news_subscriptions_user_id" ON "news_subscriptions" ("user_id")',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_news_subscriptions_contact_id" ON "news_subscriptions" ("contact_id")',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_news_subscriptions_address_code" ON "news_subscriptions" ("address_code")',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_news_subscriptions_sync_due_at" ON "news_subscriptions" ("sync_due_at") WHERE "sync_due_at" IS NOT NULL',
    );
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "resend_contact_deletions" (
        "contact_id" character varying(64) NOT NULL,
        "due_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        CONSTRAINT "PK_resend_contact_deletions" PRIMARY KEY ("contact_id")
      )`);
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_resend_contact_deletions_due_at" ON "resend_contact_deletions" ("due_at")',
    );
    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "${FUNCTION}"() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF OLD."contact_id" IS NOT NULL THEN
          INSERT INTO "resend_contact_deletions" ("contact_id", "due_at")
          VALUES (OLD."contact_id", now())
          ON CONFLICT ("contact_id") DO NOTHING;
        END IF;
        RETURN NULL;
      END;
      $$`);
    await queryRunner.query(`DROP TRIGGER IF EXISTS "${TRIGGER}" ON "news_subscriptions"`);
    await queryRunner.query(`
      CREATE TRIGGER "${TRIGGER}"
      AFTER DELETE ON "news_subscriptions"
      FOR EACH ROW EXECUTE FUNCTION "${FUNCTION}"()`);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    for (const table of ["news_subscriptions", "resend_contact_deletions"]) {
      const { present } = parseFirstRow(
        "newsEmails.down.table",
        z.object({ present: z.boolean() }),
        await queryRunner.query(`SELECT to_regclass('"${table}"') IS NOT NULL AS "present"`),
      );
      if (!present) {
        continue;
      }
      await queryRunner.query(`LOCK TABLE "${table}" IN ACCESS EXCLUSIVE MODE`);
      const { found } = parseFirstRow(
        "newsEmails.down.rows",
        z.object({ found: z.boolean() }),
        await queryRunner.query(`SELECT EXISTS (SELECT 1 FROM "${table}") AS "found"`),
      );
      if (found) {
        throw new Error(NEWS_EMAILS_DOWN_REFUSAL);
      }
    }
    await queryRunner.query('DROP TABLE IF EXISTS "news_subscriptions"');
    await queryRunner.query(`DROP FUNCTION IF EXISTS "${FUNCTION}"()`);
    await queryRunner.query('DROP TABLE IF EXISTS "resend_contact_deletions"');
  }
}
