import { getMetadataArgsStorage } from "typeorm";
import { describe, expect, it } from "vite-plus/test";
import { ENTITIES } from "../config/typeorm.options";
import { FLUMP_RETENTION_POLICIES } from "../product/retention-policies";
import { columnsOf } from "../testing/entity-columns";
import {
  describeRetentionReport,
  RetentionLockNotReleasedError,
  runRetentionPurge,
} from "./retention";
import type { Queryable } from "./retention";

/** Tables whose expires_at is not a retention date, with the reason. */
const EXPIRES_AT_NOT_RETENTION: Record<string, string> = {
  bank_connections:
    "expires_at is the provider access token's expiry; the row lives until disconnect or erasure",
};

describe("retention policies (BE-06, D4)", () => {
  it("every entity table with an expires_at column has a policy", () => {
    const tables = getMetadataArgsStorage()
      .tables.filter((t) => ENTITIES.includes(t.target as never))
      .filter((t) => columnsOf(t.target).some((c) => c.options.name === "expires_at"))
      .map((t) => t.name);
    const covered = new Set([
      ...FLUMP_RETENTION_POLICIES.map((p) => p.table),
      ...Object.keys(EXPIRES_AT_NOT_RETENTION),
    ]);
    expect(tables.length).toBeGreaterThan(0);
    expect(tables.filter((t) => t && !covered.has(t))).toEqual([]);
  });

  it("a clear policy blanks rows and stops them matching, so its batch loop ends", () => {
    const clears = FLUMP_RETENTION_POLICIES.filter((p) => p.clear);
    expect(clears.map((p) => p.name)).toEqual([
      "ask_usage_stale_pending",
      "receipt_reads_stale_pending",
      "import_batches_staged_expired",
      "business_invitations_expired",
    ]);
    // Pending AI questions are settled as fallbacks, outside the where.
    expect(clears[0]?.where).toContain(`"outcome" = 'pending'`);
    expect(clears[0]?.clear).toBe(`"outcome" = 'fallback', "reason" = 'stale'`);
    // Receipts still being read are settled as failed.
    expect(clears[1]?.where).toContain(`"outcome" = 'pending'`);
    expect(clears[1]?.clear).toBe(`"outcome" = 'failed'`);
    // The where selects staged rows; the SET moves them to expired, outside the where.
    expect(clears[2]?.where).toContain(`"status" = 'staged'`);
    expect(clears[2]?.clear).toContain(`"status" = 'expired'`);
    expect(clears[3]?.where).toContain(`"invite_expires_at"`);
    expect(clears[3]?.clear).toContain(`"invite_expires_at" = NULL`);
  });

  it("deletes a feedback note 12 months after it was sent (owner, 11 Dec 2026)", () => {
    const policy = FLUMP_RETENTION_POLICIES.find((p) => p.name === "feedback_reports");
    // A plain DELETE on created_at, strictly older than 12 months: a note sent at
    // 2025-11-14T03:15:00Z is kept by a run at 2026-11-14T03:15:00Z and goes at the next run
    // (the integration spec checks both sides of that edge against Postgres).
    expect(policy).toEqual({
      name: "feedback_reports",
      table: "feedback_reports",
      where: `"created_at" < $1::timestamptz - interval '12 months'`,
      reason:
        "a note sent with Send feedback is kept 12 months after it was sent, then deleted (privacy notice 0.8)",
    });
  });

  it("names are unique and every policy says why", () => {
    const names = FLUMP_RETENTION_POLICIES.map((p) => p.name);
    expect(new Set(names).size).toBe(names.length);
    for (const p of FLUMP_RETENTION_POLICIES) {
      expect(p.reason.length).toBeGreaterThan(10);
      expect(p.where).toContain("$1");
    }
  });

  it("describes a report as names and counts only", () => {
    expect(
      describeRetentionReport({
        skipped: false,
        deleted: { audit_events: 3, import_batches: 0 },
        inactiveAccountsDue: 1,
      }),
    ).toEqual([
      "retention audit_events deleted=3",
      "retention import_batches deleted=0",
      "retention inactive_accounts_due=1",
    ]);
    expect(describeRetentionReport({ skipped: true, deleted: {}, inactiveAccountsDue: 0 })).toEqual(
      ["retention skipped: another run holds the lock"],
    );
    expect(
      describeRetentionReport({
        skipped: true,
        skipReason: "recent",
        deleted: {},
        inactiveAccountsDue: 0,
      }),
    ).toEqual(["retention skipped: a run finished recently"]);
  });
});

/** Unlock fails `failures` times; records ROLLBACK and each unlock attempt. */
function unlockFails(failures: number): { db: Queryable; calls: Array<string> } {
  const calls: Array<string> = [];
  let left = failures;
  const db: Queryable = {
    query: async (sql) => {
      if (sql.includes("pg_try_advisory_lock")) {
        return [{ locked: true }];
      }
      if (sql.includes("to_regclass")) {
        return [{ t: null }];
      }
      if (sql.includes("count(*)")) {
        return [{ n: 0 }];
      }
      if (sql.includes("pg_advisory_unlock")) {
        calls.push("UNLOCK");
        if (left-- > 0) {
          throw new Error("current transaction is aborted");
        }
        return [];
      }
      if (sql.trim() === "ROLLBACK") {
        calls.push("ROLLBACK");
      }
      return [];
    },
  };
  return { db, calls };
}

/** Records each statement's first words; `failDelete` makes the DELETE throw. */
function fakeDb(failDelete = false): { db: Queryable; calls: Array<string> } {
  const calls: Array<string> = [];
  const db: Queryable = {
    query: async (sql, params) => {
      const text = sql.trim();
      if (text.startsWith("WITH doomed")) {
        calls.push("DELETE");
        if (failDelete) {
          throw new Error("delete refused");
        }
        return [];
      }
      if (text.includes("set_config")) {
        calls.push(`set_config ${String(params?.[0])}=${String(params?.[1])}`);
        return [];
      }
      if (text.includes('INSERT INTO "retention_runs"')) {
        calls.push(`RECORD ${text.includes("'failed'") ? "failed" : "ok"}`);
        return [];
      }
      if (text.includes("pg_try_advisory_lock")) {
        return [{ locked: true }];
      }
      if (text.includes("to_regclass")) {
        return [{ t: "x" }];
      }
      if (text.includes("count(*)")) {
        return [{ n: 0 }];
      }
      if (text.includes("pg_advisory_unlock")) {
        calls.push("UNLOCK");
        return [];
      }
      calls.push(text);
      return [];
    },
  };
  return { db, calls };
}

describe("retention and the audit_events delete guard (SEC-F)", () => {
  const NOW = new Date("2026-11-15T03:15:00Z");
  const audit = FLUMP_RETENTION_POLICIES.filter((p) => p.table === "audit_events");
  const other = FLUMP_RETENTION_POLICIES.filter((p) => p.name === "import_batches");

  it("only audit_events is marked for the guarded delete", () => {
    expect(
      FLUMP_RETENTION_POLICIES.filter((p) => p.guardedAuditDelete).map((p) => p.table),
    ).toEqual(["audit_events"]);
  });

  it("declares the retention reason inside a transaction around each audit_events batch", async () => {
    const { db, calls } = fakeDb();
    await runRetentionPurge(db, NOW, audit);
    expect(calls).toEqual([
      "BEGIN",
      "set_config flump.audit_delete=retention",
      "DELETE",
      "COMMIT",
      "RECORD ok",
      "UNLOCK",
    ]);
  });

  it("rolls back and rethrows when the audit_events delete fails, then releases the lock", async () => {
    const { db, calls } = fakeDb(true);
    await expect(runRetentionPurge(db, NOW, audit)).rejects.toThrow("delete refused");
    expect(calls).toEqual([
      "BEGIN",
      "set_config flump.audit_delete=retention",
      "DELETE",
      "ROLLBACK",
      "RECORD failed",
      "UNLOCK",
    ]);
  });

  it("other tables delete as before: no transaction and no reason", async () => {
    const { db, calls } = fakeDb();
    await runRetentionPurge(db, NOW, other);
    expect(calls).toEqual(["DELETE", "RECORD ok", "UNLOCK"]);
  });

  it("an unlock refused by an aborted transaction rolls back and unlocks again", async () => {
    const { db, calls } = unlockFails(1);
    await expect(runRetentionPurge(db, NOW, other)).resolves.toMatchObject({ skipped: false });
    expect(calls).toEqual(["UNLOCK", "ROLLBACK", "UNLOCK"]);
  });

  it("an unlock that fails twice throws RetentionLockNotReleasedError", async () => {
    const { db, calls } = unlockFails(2);
    await expect(runRetentionPurge(db, NOW, other)).rejects.toBeInstanceOf(
      RetentionLockNotReleasedError,
    );
    expect(calls).toEqual(["UNLOCK", "ROLLBACK", "UNLOCK"]);
  });

  it("a lock row that does not parse releases the lock, then throws", async () => {
    const calls: Array<string> = [];
    const db: Queryable = {
      query: async (sql) => {
        if (sql.includes("pg_try_advisory_lock")) {
          return [{ locked: "t" }];
        }
        if (sql.includes("pg_advisory_unlock")) {
          calls.push("UNLOCK");
        } else {
          calls.push("OTHER");
        }
        return [];
      },
    };
    await expect(runRetentionPurge(db, NOW, other)).rejects.toThrow("retention.try-lock");
    expect(calls).toEqual(["UNLOCK"]);
  });
});
