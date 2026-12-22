import { randomBytes, randomUUID } from "node:crypto";
import { DataSource } from "typeorm";
import { describe, expect, it, vi } from "vite-plus/test";
import { manualAdminGrantProviderRef } from "../../billing/manual-admin-grant";
import { AuditEvent } from "../../entities/audit-event.entity";
import { BillingAdminService } from "./billing-admin.service";

const randId = (prefix: string) => `${prefix}_${randomBytes(6).toString("hex")}`;

type QueryResult = Array<object> | [Array<object>, number];

interface CapturedAuditRow {
  userId?: string | null;
  action?: string;
  actorType?: string;
  targetId?: string | null;
  requestId?: string | null;
  metadata?: Record<string, string | number | boolean | Array<string>>;
}

function makeHarness(options: {
  queryResults?: Array<QueryResult>;
  auditInsertImpl?: () => Promise<void>;
  entitlement?: {
    plus: boolean;
    until: string | null;
    source: "manual" | "stripe" | null;
    shared: boolean;
  };
}) {
  const queries: Array<{ sql: string; params: unknown }> = [];
  const auditInserts: Array<CapturedAuditRow> = [];
  let queryIndex = 0;

  const dataSource = new DataSource({ type: "postgres" });
  const manager = dataSource.manager;

  const recordQuery = async (sql: string, params?: unknown) => {
    queries.push({ sql, params });
    return options.queryResults?.[queryIndex++] ?? [];
  };
  vi.spyOn(manager, "query").mockImplementation(recordQuery);
  vi.spyOn(dataSource, "query").mockImplementation(recordQuery);

  const auditInsert = vi.fn(async (row: CapturedAuditRow) => {
    if (options.auditInsertImpl) {
      await options.auditInsertImpl();
      return { identifiers: [], generatedMaps: [], raw: [] };
    }
    auditInserts.push(row);
    return { identifiers: [], generatedMaps: [], raw: [] };
  });

  const originalGetRepository = manager.getRepository.bind(manager);
  vi.spyOn(manager, "getRepository").mockImplementation((entity) => {
    if (entity === AuditEvent) {
      return Object.assign(originalGetRepository(AuditEvent), { insert: auditInsert });
    }
    return originalGetRepository(entity);
  });

  vi.spyOn(dataSource, "transaction").mockImplementation(async (arg1, arg2?) => {
    const work = typeof arg1 === "function" ? arg1 : arg2;
    if (!work) {
      throw new Error("missing transaction callback");
    }
    return work(manager);
  });

  const expectedEntitlement = options.entitlement ?? {
    plus: false,
    until: null,
    source: null,
    shared: false,
  };
  const planService = {
    getEntitlement: vi.fn(async () => expectedEntitlement),
  };

  const service = new BillingAdminService(dataSource, planService);
  return { service, manager, queries, auditInserts, planService };
}

describe("BillingAdminService", () => {
  it("inserts a manual active grant with NULL period end, records an audit row, and returns the caller's entitlement", async () => {
    const userId = randId("user");
    const grantId = randomUUID();
    const expectedRef = manualAdminGrantProviderRef(userId);
    const { service, manager, queries, auditInserts, planService } = makeHarness({
      queryResults: [[{ id: grantId }]],
      entitlement: { plus: true, until: null, source: "manual", shared: false },
    });

    const result = await service.setManualPlus(userId, true);

    expect(result).toEqual({
      enabled: true,
      entitlements: { plus: true, until: null, source: "manual", shared: false },
    });
    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toContain(`INSERT INTO "entitlement_grants"`);
    expect(queries[0]?.sql).toContain(`VALUES ($1, 'manual', 'manual', $2, 'active', NULL, NULL)`);
    expect(queries[0]?.sql).toContain(`ON CONFLICT ("source", "provider_ref") DO NOTHING`);
    expect(queries[0]?.params).toEqual([userId, expectedRef]);
    expect(auditInserts).toEqual([
      {
        userId,
        action: "entitlement.manual_granted",
        actorType: "user",
        targetId: grantId,
        requestId: null,
        metadata: { providerRef: expectedRef },
      },
    ]);
    expect(planService.getEntitlement).toHaveBeenCalledWith(userId, expect.any(Date), manager);
  });

  it("writes no audit event when enabling while the manual grant already exists, and says enabled even when another open-ended grant is the source", async () => {
    const userId = randId("user");
    const { service, auditInserts, planService } = makeHarness({
      queryResults: [[]],
      entitlement: { plus: true, until: null, source: "stripe", shared: false },
    });

    const result = await service.setManualPlus(userId, true);

    expect(result).toEqual({
      enabled: true,
      entitlements: { plus: true, until: null, source: "stripe", shared: false },
    });
    expect(auditInserts).toEqual([]);
    expect(planService.getEntitlement).toHaveBeenCalledTimes(1);
  });

  it("deletes only the caller's manual admin grant, records an audit row, and returns the updated entitlement", async () => {
    const userId = randId("user");
    const grantId = randomUUID();
    const expectedRef = manualAdminGrantProviderRef(userId);
    const { service, manager, queries, auditInserts, planService } = makeHarness({
      queryResults: [[[{ id: grantId }], 1]],
      entitlement: { plus: false, until: null, source: null, shared: false },
    });

    const result = await service.setManualPlus(userId, false);

    expect(result).toEqual({
      enabled: false,
      entitlements: { plus: false, until: null, source: null, shared: false },
    });
    expect(queries).toHaveLength(1);
    expect(queries[0]?.sql).toContain(`DELETE FROM "entitlement_grants"`);
    expect(queries[0]?.sql).toContain(
      `WHERE "user_id" = $1 AND "source" = 'manual' AND "provider_ref" = $2`,
    );
    expect(queries[0]?.params).toEqual([userId, expectedRef]);
    expect(auditInserts).toEqual([
      {
        userId,
        action: "entitlement.manual_removed",
        actorType: "user",
        targetId: grantId,
        requestId: null,
        metadata: { providerRef: expectedRef },
      },
    ]);
    expect(planService.getEntitlement).toHaveBeenCalledWith(userId, expect.any(Date), manager);
  });

  it("writes no audit event when disabling and no manual admin grant exists", async () => {
    const userId = randId("user");
    const { service, auditInserts, planService } = makeHarness({
      queryResults: [[[], 0]],
      entitlement: { plus: false, until: null, source: null, shared: false },
    });

    const result = await service.setManualPlus(userId, false);

    expect(result).toEqual({
      enabled: false,
      entitlements: { plus: false, until: null, source: null, shared: false },
    });
    expect(auditInserts).toEqual([]);
    expect(planService.getEntitlement).toHaveBeenCalledTimes(1);
  });

  it.each([
    ["exists", [{ id: "grant_1" }], true],
    ["is absent", [], false],
  ] as const)(
    "GET reads enabled from the caller's own manual admin grant (grant %s), apart from the entitlement source",
    async (_label, rows, enabled) => {
      const userId = randId("user");
      const { service, queries, planService } = makeHarness({
        queryResults: [rows.map((r) => ({ ...r }))],
        entitlement: { plus: true, until: null, source: "stripe", shared: false },
      });

      const result = await service.getManualPlus(userId);

      expect(result).toEqual({
        enabled,
        entitlements: { plus: true, until: null, source: "stripe", shared: false },
      });
      expect(queries).toHaveLength(1);
      expect(queries[0]?.sql).toContain(
        `WHERE "user_id" = $1 AND "source" = 'manual' AND "provider_ref" = $2`,
      );
      expect(queries[0]?.params).toEqual([userId, `admin:${userId}`]);
      expect(planService.getEntitlement).toHaveBeenCalledWith(userId);
    },
  );

  it("propagates audit insert failure so the transaction rolls back", async () => {
    const userId = randId("user");
    const grantId = randomUUID();
    const { service, planService } = makeHarness({
      queryResults: [[{ id: grantId }]],
      auditInsertImpl: () => Promise.reject(new Error("audit insert failed")),
    });

    await expect(service.setManualPlus(userId, true)).rejects.toThrow("audit insert failed");
    expect(planService.getEntitlement).not.toHaveBeenCalled();
  });
});
