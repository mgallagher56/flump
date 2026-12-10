import type { MigrationInterface, QueryRunner } from "typeorm";
import { takeMigrationLock } from "../config/migration-lock";

// Agent change sets (spec PR A): committing and undoing a change set each write one audit row,
// 'change_set.committed' and 'change_set.reverted', with the batch id as target and no metadata.
// Only the CHECK changes, the same way as AuditActionUserExported1795000000000: drop, add NOT
// VALID, validate, in one transaction, which is acceptable because audit_events is small.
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
];
export const CHANGE_SET_ACTIONS = ["change_set.committed", "change_set.reverted"];
const AFTER = [...BEFORE, ...CHANGE_SET_ACTIONS];
const inList = (actions: Array<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

export const CHANGE_SET_DOWN_REFUSAL =
  "audit_events contains change_set rows; export or archive them before reverting";

/** The EXISTS row says a change_set row is present. */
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

export class AuditActionChangeSet1795800000000 implements MigrationInterface {
  name = "AuditActionChangeSet1795800000000";

  public async up(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    await replaceCheck(queryRunner, inList(AFTER));
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await takeMigrationLock(queryRunner);
    // The audit trail is append-only: reverting never deletes or rewrites a row. While any
    // change_set row exists the older CHECK cannot hold, so the revert is refused unchanged.
    const rows: unknown = await queryRunner.query(
      `SELECT EXISTS (SELECT 1 FROM "audit_events" WHERE "action" = ANY($1::text[])) AS "found"`,
      [CHANGE_SET_ACTIONS],
    );
    if (Array.isArray(rows) && rows.some(isFoundRow)) {
      throw new Error(CHANGE_SET_DOWN_REFUSAL);
    }
    await replaceCheck(queryRunner, inList(BEFORE));
  }
}
