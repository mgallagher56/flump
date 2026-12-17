import type { QueryRunner } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { AUDIT_ACTIONS } from "../entities/audit-event.entity";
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

const sqlOf = (query: ReturnType<typeof vi.fn>) => query.mock.calls.map(([sql]) => String(sql));
const inList = (actions: ReadonlyArray<string>) =>
  `"action" IN (${actions.map((a) => `'${a}'`).join(", ")})`;

describe("AuditActionChangeSet1795800000000", () => {
  it("up replaces the action CHECK with the entity's list, dropped, added NOT VALID, then validated", async () => {
    const { query, runner: qr } = runner();
    await new AuditActionChangeSet1795800000000().up(qr);
    const sql = sqlOf(query);
    expect(sql[0]).toBe("SET LOCAL statement_timeout = 0");
    const drop = sql.indexOf(
      `ALTER TABLE "audit_events" DROP CONSTRAINT IF EXISTS "${AUDIT_ACTION_CONSTRAINT}"`,
    );
    const upActions = AUDIT_ACTIONS.filter((a) => !a.startsWith("billing."));
    const add = sql.indexOf(
      `ALTER TABLE "audit_events" ADD CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}" CHECK (${inList(upActions)}) NOT VALID`,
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
    const before = AUDIT_ACTIONS.filter(
      (a) => !a.startsWith("change_set.") && !a.startsWith("billing."),
    );
    expect(sql).toContain(
      `ALTER TABLE "audit_events" ADD CONSTRAINT "${AUDIT_ACTION_CONSTRAINT}" CHECK (${inList(before)}) NOT VALID`,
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
