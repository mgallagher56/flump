import "reflect-metadata";
import type { AiDataSet } from "@flump/api-contract";
import { AuthenticationError, AuthorizationError } from "@flump/mcp";
import { Logger, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { AuditEvent } from "../../entities/audit-event.entity";
import { Consent } from "../../entities/consent.entity";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import type { FeatureStatesService } from "../../features/feature-states.service";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { fakeAuthGate } from "../../testing/fake-auth-gate";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { McpOAuthConnectionService } from "./mcp-oauth-connection.service";
import type { McpOAuthClaims } from "./mcp-oauth.verifier";

// AI apps connected through Flump sign-in against real Postgres: the connection made on first use
// with its consent and audit row, one row per authorization, revocation that holds while AuthKit
// still issues tokens, the shared-nothing refusal, the gates a token gets, the IDOR-safe list and
// revoke, and usage counting. Same throwaway-database rules as migrations.integration.spec.ts (this
// suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_test \
//     bunx vitest run src/modules/agent/mcp-oauth-connection.service.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const CIMD = "https://claude.example/oauth/client-metadata.json";

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "MCP OAuth connections (real Postgres)",
  () => {
    let ds: DataSource;
    let person = "";
    let n = 0;
    const budgetOnly: Array<AiDataSet> = ["budget"];
    const shared = { dataSets: [...budgetOnly], showPersonalDetails: false };
    const aiDataAccess = { forMcp: vi.fn(async () => shared) };
    let gate = fakeAuthGate();

    const service = (
      overrides: {
        features?: Pick<FeatureStatesService, "isEnabled">;
        plan?: ReturnType<typeof allowAllPlanService>;
      } = {},
    ) =>
      new McpOAuthConnectionService(
        ds.getRepository(McpOAuthConnection),
        gate,
        overrides.features ?? ALL_AREAS_ON,
        overrides.plan ?? allowAllPlanService(),
        aiDataAccess,
      );

    const claims = (over: Partial<McpOAuthClaims> = {}): McpOAuthClaims => ({
      userId: person,
      clientId: CIMD,
      sessionKey: "a".repeat(64),
      grantedScopes: ["openid", "offline_access"],
      ...over,
    });

    beforeAll(async () => {
      Logger.overrideLogger(false);
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(() => {
      // audit_events refuses deletes, so each test has a person of its own.
      n += 1;
      person = `user_oauth_${n}`;
      gate = fakeAuthGate();
      aiDataAccess.forMcp.mockClear();
      shared.dataSets = [...budgetOnly];
    });

    const rows = () => ds.getRepository(McpOAuthConnection).find({ where: { userId: person } });
    const audits = () =>
      ds.getRepository(AuditEvent).find({ where: { userId: person }, order: { createdAt: "ASC" } });
    const consents = () => ds.getRepository(Consent).find({ where: { userId: person } });

    it("makes the connection on first use, with one ai_access consent and one audit row", async () => {
      const access = await service().resolve(
        claims({ grantedScopes: ["openid", "flump:propose"] }),
      );
      const [row] = await rows();
      expect(access).toEqual({
        userId: person,
        connectionId: must(row, "row").id,
        grantedScopes: ["openid", "flump:propose"],
      });
      expect(row).toMatchObject({
        clientId: CIMD,
        clientName: "claude.example",
        scopes: ["openid", "flump:propose"],
        totalToolCalls: 0,
        revokedAt: null,
      });
      expect((await audits()).map((a) => [a.action, a.targetId])).toEqual([
        ["mcp_connection.connected", must(row, "row").id],
      ]);
      expect((await consents()).map((c) => [c.kind, c.targetId, c.withdrawnAt])).toEqual([
        ["ai_access", must(row, "row").id, null],
      ]);
    });

    it("reuses the connection for later tokens of the same authorization", async () => {
      const first = await service().resolve(claims());
      const second = await service().resolve(claims({ grantedScopes: ["openid"] }));
      expect(second.connectionId).toBe(first.connectionId);
      // The later token's own scopes decide, not the ones stored at first use.
      expect(second.grantedScopes).toEqual(["openid"]);
      expect(await rows()).toHaveLength(1);
      expect(await audits()).toHaveLength(1);
      // The data access gate is for a new connection only.
      expect(aiDataAccess.forMcp).toHaveBeenCalledTimes(1);
    });

    it("keeps two first calls at once to one row and one consent", async () => {
      const [a, b] = await Promise.all([service().resolve(claims()), service().resolve(claims())]);
      expect(a.connectionId).toBe(b.connectionId);
      expect(await rows()).toHaveLength(1);
      expect(await consents()).toHaveLength(1);
    });

    it("makes a new connection for a new authorization of the same app", async () => {
      const first = await service().resolve(claims());
      const other = await service().resolve(claims({ sessionKey: "b".repeat(64) }));
      expect(other.connectionId).not.toBe(first.connectionId);
      expect(await rows()).toHaveLength(2);
    });

    it("refuses a new connection while nothing is shared, recording nothing", async () => {
      shared.dataSets = [];
      const error = await caught(service().resolve(claims()), AuthorizationError);
      expect(error.code).toBe("ai_data_access_required");
      expect(await rows()).toEqual([]);
      expect(await audits()).toEqual([]);
      expect(await consents()).toEqual([]);
    });

    it("keeps an existing connection working after the person shares nothing", async () => {
      const first = await service().resolve(claims());
      shared.dataSets = [];
      await expect(service().resolve(claims())).resolves.toMatchObject({
        connectionId: first.connectionId,
      });
    });

    it("refuses a revoked connection while AuthKit still issues its tokens, as genuine", async () => {
      const { connectionId } = await service().resolve(claims());
      await expect(service().revoke(person, connectionId)).resolves.toEqual({ success: true });
      const error = await caught(service().resolve(claims()), AuthenticationError);
      expect(error.genuine).toBe(true);
      expect(error.message).toContain("disconnected in Flump");
      const [row] = await rows();
      expect(row?.revokedAt).toBeInstanceOf(Date);
      expect((await audits()).map((a) => a.action)).toEqual([
        "mcp_connection.connected",
        "mcp_connection.revoked",
      ]);
      expect((await consents())[0]?.withdrawnAt).toBeInstanceOf(Date);
    });

    it("revokes once: a second revoke keeps the first time and records nothing", async () => {
      const { connectionId } = await service().resolve(claims());
      await service().revoke(person, connectionId);
      const before = must((await rows())[0], "row").revokedAt;
      await service().revoke(person, connectionId);
      expect(must((await rows())[0], "row").revokedAt).toEqual(before);
      expect(await audits()).toHaveLength(2);
    });

    it("never lists or revokes another person's connection (the same 404 as a missing one)", async () => {
      const { connectionId } = await service().resolve(claims());
      const owner = person;
      const list = await service().listPage("user_someone_else", { limit: 10 });
      expect(list.items).toEqual([]);
      await caught(service().revoke("user_someone_else", connectionId), NotFoundException);
      await caught(
        service().revoke(owner, "00000000-0000-4000-8000-000000000000"),
        NotFoundException,
      );
      expect(must((await rows())[0], "row").revokedAt).toBeNull();
    });

    it("lists the person's connections newest first, without the authorization key", async () => {
      const first = await service().resolve(claims());
      const second = await service().resolve(
        claims({ clientId: "client_01DCR", sessionKey: "c".repeat(64) }),
      );
      await service().revoke(person, first.connectionId);
      const page = await service().listPage(person, { limit: 10 });
      expect(page.nextCursor).toBeNull();
      expect(page.items.map((i) => i.id)).toEqual([second.connectionId, first.connectionId]);
      expect(page.items[0]).toMatchObject({
        clientId: "client_01DCR",
        clientName: null,
        isRevoked: false,
        revokedAt: null,
      });
      expect(page.items[1]).toMatchObject({ isRevoked: true });
      expect(Object.keys(page.items[0] ?? {})).not.toContain("sessionKey");
    });

    it("counts tool calls and the time of last use", async () => {
      const { connectionId } = await service().resolve(claims());
      await service().recordRequest(connectionId, 2);
      await service().recordRequest(connectionId, 3);
      const [row] = await rows();
      expect(row?.totalToolCalls).toBe(5);
      expect(row?.lastUsedAt).toBeInstanceOf(Date);
    });

    it("refuses an erased account without making a connection", async () => {
      gate = fakeAuthGate({ erased: [person] });
      const error = await caught(service().resolve(claims()), AuthorizationError);
      expect(error.code).toBe("account_deleted");
      expect(await rows()).toEqual([]);
    });

    it("applies the token gates: beta membership, terms, Connect AI rollout and Flump Plus", async () => {
      const saved = process.env.BETA_ALLOWED_USER_IDS;
      try {
        process.env.BETA_ALLOWED_USER_IDS = "user_someone_else";
        gate = fakeAuthGate();
        expect((await caught(service().resolve(claims()), AuthorizationError)).code).toBe(
          "not_invited",
        );
        gate = fakeAuthGate({ members: [person], agreed: [] });
        expect((await caught(service().resolve(claims()), AuthorizationError)).code).toBe(
          "terms_not_accepted",
        );
      } finally {
        if (saved === undefined) {
          delete process.env.BETA_ALLOWED_USER_IDS;
        } else {
          process.env.BETA_ALLOWED_USER_IDS = saved;
        }
      }
      gate = fakeAuthGate();
      const off = { isEnabled: async () => false };
      expect(
        (await caught(service({ features: off }).resolve(claims()), AuthorizationError)).code,
      ).toBe("connect_ai_unavailable");
      const noPlus = allowAllPlanService({
        isPlusEnforcedFor: async () => true,
        getEntitlement: async () => ({ plus: false, until: null, source: null }),
      });
      expect(
        (await caught(service({ plan: noPlus }).resolve(claims()), AuthorizationError)).code,
      ).toBe("plus_required");
      expect(await rows()).toEqual([]);
    });

    it("refuses everyone while the kill switch is on", async () => {
      const saved = process.env.MCP_ENABLED;
      process.env.MCP_ENABLED = "false";
      try {
        expect((await caught(service().resolve(claims()), AuthorizationError)).code).toBe(
          "mcp_disabled",
        );
      } finally {
        if (saved === undefined) {
          delete process.env.MCP_ENABLED;
        } else {
          process.env.MCP_ENABLED = saved;
        }
      }
    });
  },
);
