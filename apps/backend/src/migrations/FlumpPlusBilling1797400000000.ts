import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

export const STRIPE_DELETION_TRIGGER = "TRG_billing_customers_queue_stripe_deletion";
export const STRIPE_DELETION_FUNCTION = "flump_queue_stripe_customer_deletion";
export const BILLING_AUDIT_ACTION_CONSTRAINT = "CHK_audit_events_action";

const AUDIT_ACTIONS_BEFORE = [
  "mcp_token.minted",
  "mcp_token.revoked",
  "bank_connection.connected",
  "bank_connection.disconnected",
  "account.deleted",
  "financial_data.reset",
  "user.deleted",
  "user.exported",
  "session.signed_out",
  "change_set.committed",
  "change_set.reverted",
];
export const BILLING_AUDIT_ACTIONS = [
  "billing.dispute_created",
  "billing.dispute_closed",
  "billing.early_fraud_warning_created",
];
const AUDIT_ACTIONS_AFTER = [...AUDIT_ACTIONS_BEFORE, ...BILLING_AUDIT_ACTIONS];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const BILLING_DOWN_REFUSAL =
  "audit_events contains billing rows; export or archive them before reverting";

function isFoundRow(row: unknown): boolean {
  return typeof row === "object" && row !== null && "found" in row && row.found === true;
}

async function replaceAuditActionCheck(queryRunner: QueryRunner, expr: string): Promise<void> {
  await queryRunner.query(
    `ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "${BILLING_AUDIT_ACTION_CONSTRAINT}"`,
  );
  await queryRunner.query(
    `ALTER TABLE "audit_events" ADD CONSTRAINT "${BILLING_AUDIT_ACTION_CONSTRAINT}" CHECK (${expr}) NOT VALID`,
  );
  await queryRunner.query(
    `ALTER TABLE "audit_events" VALIDATE CONSTRAINT "${BILLING_AUDIT_ACTION_CONSTRAINT}"`,
  );
}

/**
 * Flump Plus billing schema:
 * - `billing_customers`: user_id -> stripe_customer_id mapping.
 * - `entitlement_grants`: Plus entitlement grants from Stripe, app stores, or manual grants.
 * - `billing_events`: Stripe webhook event idempotency log.
 * - `stripe_customer_deletions` + delete trigger on `billing_customers`: durable outbox so
 *   account deletion cancels subscriptions and deletes the Stripe customer out-of-band.
 * - `invoices.issued_at` + index: tracks exact issuance timestamp for monthly free-plan limit.
 * - `audit_events` CHECK update: adds `billing.dispute_created`, `billing.dispute_closed` and
 *   `billing.early_fraud_warning_created`.
 */
export class FlumpPlusBilling1797400000000 implements MigrationInterface {
  name = "FlumpPlusBilling1797400000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "billing_customers" (
        "user_id" character varying NOT NULL,
        "stripe_customer_id" character varying(128) NOT NULL,
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_billing_customers" PRIMARY KEY ("user_id"),
        CONSTRAINT "UQ_billing_customers_stripe_customer_id" UNIQUE ("stripe_customer_id")
      )`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "entitlement_grants" (
        "id" uuid NOT NULL DEFAULT uuid_generate_v4(),
        "user_id" character varying NOT NULL,
        "source" character varying(16) NOT NULL,
        "plan" character varying(16) NOT NULL,
        "provider_ref" character varying(255) NOT NULL,
        "status" character varying(16) NOT NULL,
        "current_period_end" TIMESTAMP WITH TIME ZONE,
        "ended_reason" character varying(64),
        "created_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        "updated_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_entitlement_grants" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_entitlement_grants_enums" CHECK (
          "source" IN ('stripe', 'app_store', 'play', 'manual')
          AND "plan" IN ('monthly', 'annual', 'lifetime', 'manual')
          AND "status" IN ('active', 'ended')
        ),
        CONSTRAINT "CHK_entitlement_grants_period_end" CHECK (
          "current_period_end" IS NOT NULL OR "plan" IN ('lifetime', 'manual')
        )
      )`);
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_entitlement_grants_user_status" ON "entitlement_grants" ("user_id", "status")',
    );
    await queryRunner.query(
      'CREATE UNIQUE INDEX IF NOT EXISTS "UQ_entitlement_grants_source_provider_ref" ON "entitlement_grants" ("source", "provider_ref")',
    );

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "billing_events" (
        "event_id" character varying(255) NOT NULL,
        "type" character varying(128) NOT NULL,
        "received_at" TIMESTAMP WITH TIME ZONE NOT NULL DEFAULT now(),
        CONSTRAINT "PK_billing_events" PRIMARY KEY ("event_id")
      )`);

    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "stripe_customer_deletions" (
        "stripe_customer_id" character varying(128) NOT NULL,
        "due_at" TIMESTAMP WITH TIME ZONE NOT NULL,
        "attempts" integer NOT NULL DEFAULT 0,
        CONSTRAINT "PK_stripe_customer_deletions" PRIMARY KEY ("stripe_customer_id")
      )`);
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_stripe_customer_deletions_due_at" ON "stripe_customer_deletions" ("due_at")',
    );

    await queryRunner.query(`
      CREATE OR REPLACE FUNCTION "${STRIPE_DELETION_FUNCTION}"() RETURNS trigger
      LANGUAGE plpgsql AS $$
      BEGIN
        IF OLD."stripe_customer_id" IS NOT NULL THEN
          INSERT INTO "stripe_customer_deletions" ("stripe_customer_id", "due_at")
          VALUES (OLD."stripe_customer_id", now())
          ON CONFLICT ("stripe_customer_id") DO UPDATE
            SET "due_at" = LEAST("stripe_customer_deletions"."due_at", EXCLUDED."due_at");
        END IF;
        RETURN NULL;
      END;
      $$`);
    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "${STRIPE_DELETION_TRIGGER}" ON "billing_customers"`,
    );
    await queryRunner.query(`
      CREATE TRIGGER "${STRIPE_DELETION_TRIGGER}"
      AFTER DELETE ON "billing_customers"
      FOR EACH ROW EXECUTE FUNCTION "${STRIPE_DELETION_FUNCTION}"()`);

    await queryRunner.query(
      'ALTER TABLE "invoices" ADD COLUMN IF NOT EXISTS "issued_at" TIMESTAMP WITH TIME ZONE',
    );
    await queryRunner.query(
      'CREATE INDEX IF NOT EXISTS "IDX_invoices_user_issued_at" ON "invoices" ("user_id", "issued_at")',
    );

    await replaceAuditActionCheck(queryRunner, inList(AUDIT_ACTIONS_AFTER));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const rows: unknown = await queryRunner.query(
      `SELECT EXISTS (SELECT 1 FROM "audit_events" WHERE "action" = ANY($1::text[])) AS "found"`,
      [BILLING_AUDIT_ACTIONS],
    );
    if (Array.isArray(rows) && rows.some(isFoundRow)) {
      throw new Error(BILLING_DOWN_REFUSAL);
    }
    await replaceAuditActionCheck(queryRunner, inList(AUDIT_ACTIONS_BEFORE));

    await queryRunner.query('DROP INDEX IF EXISTS "IDX_invoices_user_issued_at"');
    await queryRunner.query('ALTER TABLE "invoices" DROP COLUMN IF EXISTS "issued_at"');

    await queryRunner.query(
      `DROP TRIGGER IF EXISTS "${STRIPE_DELETION_TRIGGER}" ON "billing_customers"`,
    );
    await queryRunner.query(`DROP FUNCTION IF EXISTS "${STRIPE_DELETION_FUNCTION}"()`);
    await queryRunner.query('DROP TABLE IF EXISTS "stripe_customer_deletions"');
    await queryRunner.query('DROP TABLE IF EXISTS "billing_events"');
    await queryRunner.query('DROP INDEX IF EXISTS "UQ_entitlement_grants_source_provider_ref"');
    await queryRunner.query('DROP INDEX IF EXISTS "IDX_entitlement_grants_user_status"');
    await queryRunner.query('DROP TABLE IF EXISTS "entitlement_grants"');
    await queryRunner.query('DROP TABLE IF EXISTS "billing_customers"');
  }
}
