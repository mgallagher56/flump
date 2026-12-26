import type { MigrationInterface, QueryRunner } from "typeorm";
import { z } from "zod";
import { parseFirstRow } from "../common/parse-rows";
import { takeMigrationLock } from "../config/migration-lock";

const CONSTRAINT = "CHK_audit_events_action";
const BEFORE = [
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
  "billing.dispute_created",
  "billing.dispute_closed",
  "billing.early_fraud_warning_created",
  "entitlement.manual_granted",
  "entitlement.manual_removed",
  "ai_data_access.changed",
  "mcp_connection.connected",
  "mcp_connection.revoked",
  "mcp_connection.approved",
  "mcp_connection.proposals_changed",
  "household.joined",
  "household.left",
  "user.email_changed",
  "view_access.given",
  "view_access.changed",
  "view_access.stopped",
  "view_access.opened",
  "view_access.left",
];
const ADDED = [
  "business.joined",
  "business.left",
  "business.person_removed",
  "business.handed_over",
  "business.closed",
];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const BUSINESS_PEOPLE_DOWN_REFUSAL =
  "a business has people, or audit records of them; reverting would lose who is in it and who it owes";

async function replaceCheck(queryRunner: QueryRunner, actions: Array<string>): Promise<void> {
  await queryRunner.query(`ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "${CONSTRAINT}"`);
  await queryRunner.query(
    `ALTER TABLE "audit_events" ADD CONSTRAINT "${CONSTRAINT}" CHECK (${inList(actions)}) NOT VALID`,
  );
  await queryRunner.query(`ALTER TABLE "audit_events" VALIDATE CONSTRAINT "${CONSTRAINT}"`);
}

export class AddBusinessPeople1799600000000 implements MigrationInterface {
  name = "AddBusinessPeople1799600000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(`ALTER TABLE "businesses"
        ADD COLUMN IF NOT EXISTS "owner_name" text,
        ADD COLUMN IF NOT EXISTS "joined_at" timestamptz`);
    await queryRunner.query(`
      CREATE TABLE IF NOT EXISTS "business_members" (
        "id" uuid NOT NULL,
        "business_id" uuid NOT NULL,
        "member_user_id" character varying,
        "name" text NOT NULL,
        "role" character varying(12) NOT NULL,
        "joined_at" timestamptz,
        "left_at" timestamptz,
        "invite_token_hash" character varying(64),
        "invite_expires_at" timestamptz,
        "created_at" timestamptz NOT NULL DEFAULT now(),
        "updated_at" timestamptz NOT NULL DEFAULT now(),
        CONSTRAINT "PK_business_members_id" PRIMARY KEY ("id"),
        CONSTRAINT "CHK_business_members_role" CHECK ("role" IN ('director', 'bookkeeper')),
        CONSTRAINT "CHK_business_members_invite" CHECK (
          ("invite_token_hash" IS NULL) = ("invite_expires_at" IS NULL)
          AND ("invite_token_hash" IS NULL OR "member_user_id" IS NULL)
        ),
        CONSTRAINT "CHK_business_members_left" CHECK ("left_at" IS NULL OR "member_user_id" IS NULL)
      )`);
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_business_members_user" ON "business_members" ("member_user_id")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_business_members_invite" ON "business_members" ("invite_token_hash")`,
    );
    await queryRunner.query(
      `CREATE UNIQUE INDEX IF NOT EXISTS "UQ_business_members_business" ON "business_members" ("id", "business_id")`,
    );
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_business_members_business" ON "business_members" ("business_id")`,
    );
    await queryRunner.query(`
      ALTER TABLE "business_members"
        DROP CONSTRAINT IF EXISTS "FK_business_members_business",
        ADD CONSTRAINT "FK_business_members_business" FOREIGN KEY ("business_id")
          REFERENCES "businesses" ("id") ON DELETE CASCADE`);
    await queryRunner.query(`
      ALTER TABLE "business_payments"
        ADD COLUMN IF NOT EXISTS "paid_by_member_id" uuid,
        DROP CONSTRAINT IF EXISTS "CHK_business_payments_member",
        ADD CONSTRAINT "CHK_business_payments_member"
          CHECK ("paid_by_member_id" IS NULL OR "paid_by" = 'owner'),
        DROP CONSTRAINT IF EXISTS "FK_business_payments_member",
        ADD CONSTRAINT "FK_business_payments_member" FOREIGN KEY ("paid_by_member_id", "business_id")
          REFERENCES "business_members" ("id", "business_id")`);
    await queryRunner.query(
      `CREATE INDEX IF NOT EXISTS "IDX_business_payments_member" ON "business_payments" ("paid_by_member_id", "business_id")`,
    );
    await replaceCheck(queryRunner, [...BEFORE, ...ADDED]);
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await queryRunner.query("SET LOCAL lock_timeout = '10s'");
    await queryRunner.query(
      `LOCK TABLE "businesses", "business_members", "business_payments", "audit_events" IN ACCESS EXCLUSIVE MODE`,
    );
    const { found } = parseFirstRow(
      "businessPeople.down.rows",
      z.object({ found: z.boolean() }),
      await queryRunner.query(`
        SELECT EXISTS (SELECT 1 FROM "business_members")
          OR EXISTS (SELECT 1 FROM "businesses" WHERE "owner_name" IS NOT NULL OR "joined_at" IS NOT NULL)
          OR EXISTS (SELECT 1 FROM "audit_events" WHERE ${inList(ADDED)}) AS "found"`),
    );
    if (found) {
      throw new Error(BUSINESS_PEOPLE_DOWN_REFUSAL);
    }
    await queryRunner.query(`
      ALTER TABLE "business_payments"
        DROP CONSTRAINT IF EXISTS "FK_business_payments_member",
        DROP CONSTRAINT IF EXISTS "CHK_business_payments_member",
        DROP COLUMN "paid_by_member_id"`);
    await queryRunner.query(`DROP TABLE "business_members"`);
    await queryRunner.query(
      `ALTER TABLE "businesses" DROP COLUMN "joined_at", DROP COLUMN "owner_name"`,
    );
    await replaceCheck(queryRunner, BEFORE);
  }
}
