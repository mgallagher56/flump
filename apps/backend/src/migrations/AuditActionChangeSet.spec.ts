import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import {
  AUDIT_ACTION_CONSTRAINT,
  AuditActionChangeSet1795800000000,
  CHANGE_SET_DOWN_REFUSAL,
} from "./AuditActionChangeSet1795800000000";

function runner(found = false) {
  const query = vi.fn(async (sql: string) => (sql.includes("SELECT EXISTS") ? [{ found }] : []));
  // The migration only calls query(); a plain object stands in for TypeORM's far wider runner.
  const qr: QueryRunner = Object.assign(Object.create(null), { query });
  return { query, runner: qr };
}

// Pinned: this migration's lists are fixed history, so they must not follow AUDIT_ACTIONS as it grows.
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
const AFTER = [...BEFORE, "change_set.committed", "change_set.reverted"];

const sqlOf = (query: ReturnType<typeof vi.fn>) => query.mock.calls.map(([sql]) => String(sql));
const inList = (actions: ReadonlyArray<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

describe("AuditActionChangeSet1795800000000", () => {
  it("up replaces the action CHECK with the change_set list, dropped, added NOT VALID, then validated", async () => {
    const { query, runner: qr } = runner();
    await new AuditActionChangeSet1795800000000().up(qr);
    const sql = sqlOf(query);
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    const drop = sql.indexOf(
      `ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "${AUDIT_ACTION_CONSTRAINT}"`,
    );
    const add = sql.indexOf(
      `ALTER TABLE "audit_events" ADD CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}" CHECK (${inList(AFTER)}) NOT VALID`,
    );
    const validate = sql.indexOf(
      `ALTER TABLE "audit_events" VALIDATE CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}"`,
    );
    expect(drop).toBeGreaterThan(0);
    expect(add).toBeGreaterThan(drop);
    expect(validate).toBeGreaterThan(add);
  });

  it("down with no change_set rows restores the list without the two actions", async () => {
    const { query, runner: qr } = runner(false);
    await new AuditActionChangeSet1795800000000().down(qr);
    const sql = sqlOf(query);
    expect(sql).toContain(
      `ALTER TABLE "audit_events" ADD CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}" CHECK (${inList(BEFORE)}) NOT VALID`,
    );
    expect(sql.some((s) => s.includes("change_set.committed') NOT VALID"))).toBe(false);
  });

  it("down is refused, changing nothing, while a change_set row exists", async () => {
    const { query, runner: qr } = runner(true);
    await expect(new AuditActionChangeSet1795800000000().down(qr)).rejects.toThrow(
      CHANGE_SET_DOWN_REFUSAL,
    );
    expect(sqlOf(query).some((s) => s.includes("ALTER TABLE"))).toBe(false);
  });
});
