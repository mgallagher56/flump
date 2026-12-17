import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

export const AUDIT_ACTION_CONSTRAINT = "CHK_audit_events_action";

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
];
export const MANUAL_ENTITLEMENT_AUDIT_ACTIONS = [
  "entitlement.manual_granted",
  "entitlement.manual_removed",
];
const AFTER = [...BEFORE, ...MANUAL_ENTITLEMENT_AUDIT_ACTIONS];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const MANUAL_ENTITLEMENT_DOWN_REFUSAL =
  "audit_events contains manual entitlement rows; export or archive them before reverting";

function isFoundRow(row: unknown): boolean {
  return typeof row === "object" && row !== null && "found" in row && row.found === true;
}

async function replaceCheck(queryRunner: QueryRunner, expr: string): Promise<void> {
  await queryRunner.query(
    `ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "${AUDIT_ACTION_CONSTRAINT}"`,
  );
  await queryRunner.query(
    `ALTER TABLE "audit_events" ADD CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}" CHECK (${expr}) NOT VALID`,
  );
  await queryRunner.query(
    `ALTER TABLE "audit_events" VALIDATE CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}"`,
  );
}

/**
 * Adds `entitlement.manual_granted` and `entitlement.manual_removed` to `CHK_audit_events_action`
 * for the admin-only manual Flump Plus switch (`POST /v1/beta/admin/plus`).
 */
export class AuditActionManualEntitlement1797500000000 implements MigrationInterface {
  name = "AuditActionManualEntitlement1797500000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await replaceCheck(queryRunner, inList(AFTER));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    const rows: unknown = await queryRunner.query(
      `SELECT EXISTS (SELECT 1 FROM "audit_events" WHERE "action" = ANY($1::text[])) AS "found"`,
      [MANUAL_ENTITLEMENT_AUDIT_ACTIONS],
    );
    if (Array.isArray(rows) && rows.some(isFoundRow)) {
      throw new Error(MANUAL_ENTITLEMENT_DOWN_REFUSAL);
    }
    await replaceCheck(queryRunner, inList(BEFORE));
  }
}
