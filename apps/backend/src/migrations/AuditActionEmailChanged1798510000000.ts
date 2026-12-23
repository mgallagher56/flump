import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

// Changing the sign-in email writes one row on the person's own trail, with no target id and no
// metadata (neither address). Only the CHECK changes, the same way as
// AuditActionHousehold1798442000000: drop, add NOT VALID, validate, in one transaction, which is
// acceptable because audit_events is small.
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
];
const ADDED = ["user.email_changed"];
const AFTER = [...BEFORE, ...ADDED];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const AUDIT_ACTION_EMAIL_CHANGED_DOWN_REFUSAL =
  "audit_events contains user.email_changed rows; export or archive them before reverting";

const isFoundRow = (row: unknown): boolean =>
  typeof row === "object" && row !== null && "found" in row && row.found === true;

async function replaceCheck(queryRunner: QueryRunner, expr: string): Promise<void> {
  await queryRunner.query(`ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "${CONSTRAINT}"`);
  await queryRunner.query(
    `ALTER TABLE "audit_events" ADD CONSTRAINT "${CONSTRAINT}" CHECK (${expr}) NOT VALID`,
  );
  await queryRunner.query(`ALTER TABLE "audit_events" VALIDATE CONSTRAINT "${CONSTRAINT}"`);
}

export class AuditActionEmailChanged1798510000000 implements MigrationInterface {
  name = "AuditActionEmailChanged1798510000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await replaceCheck(queryRunner, inList(AFTER));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // The audit trail is append-only: reverting never deletes or rewrites a row. While any
    // such row exists the older CHECK cannot hold, so the revert is refused unchanged.
    const rows: unknown = await queryRunner.query(
      `SELECT EXISTS (SELECT 1 FROM "audit_events" WHERE ${inList(ADDED)}) AS "found"`,
    );
    if (Array.isArray(rows) && rows.some(isFoundRow)) {
      throw new Error(AUDIT_ACTION_EMAIL_CHANGED_DOWN_REFUSAL);
    }
    await replaceCheck(queryRunner, inList(BEFORE));
  }
}
