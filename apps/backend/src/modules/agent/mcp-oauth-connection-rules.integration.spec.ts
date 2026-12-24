import "reflect-metadata";
import { AuthenticationError, AuthorizationError, ConnectionNotApprovedError } from "@flump/mcp";
import { ConflictException, Logger, NotFoundException } from "@nestjs/common";
import { DataSource } from "typeorm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { AuditEvent } from "../../entities/audit-event.entity";
import { Consent } from "../../entities/consent.entity";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { UserProfile } from "../../entities/user-profile.entity";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { fakeAuthGate } from "../../testing/fake-auth-gate";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { fencedRequest } from "../privacy/user-data-lock";
import { McpOAuthConnectionService } from "./mcp-oauth-connection.service";
import type { McpOAuthClaims } from "./mcp-oauth.verifier";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const APP = "https://claude.example/oauth/client-metadata.json";
const uuid = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, "0")}`;
const MADE = new Date("2026-12-01T09:00:00.000Z");
const LATER = new Date("2026-12-02T09:00:00.000Z");
const LATEST = new Date("2026-12-03T09:00:00.000Z");

const NOT_FOUND = {
  message: "AI connection not found.",
  error: "Not Found",
  statusCode: 404,
};
const REVOKED = {
  code: "connection_revoked",
  message: "This AI app was disconnected. Connect it again from the app, then approve it here.",
};
const NOT_APPROVED = {
  code: "connection_not_approved",
  message: "Approve this AI app before you change what it can do.",
};
const STALE = {
  code: "precondition_failed",
  message: "This was changed somewhere else since you loaded it. Reload it and try again.",
};

const noPlus = () =>
  allowAllPlanService({
    isPlusEnforcedFor: async () => true,
    getEntitlement: async () => ({ plus: false, until: null, source: null, shared: false }),
  });
const hoursAgo = (hours: number) => new Date(Date.now() - hours * 3_600_000);
const nothing = (): Promise<void> => Promise.resolve();
const noQuery = () => Promise.reject(new Error("no query expected"));

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "MCP OAuth connection rules (real Postgres)",
  () => {
    let ds: DataSource;
    let person = "";
    let n = 0;
    let beforeApproval: () => Promise<void> = nothing;
    let assertAnyShared = vi.fn(async (_userId: string) => {
      await beforeApproval();
      return ["budget" as const];
    });

    const repo = () => ds.getRepository(McpOAuthConnection);

    const service = (
      over: {
        repo?: ConstructorParameters<typeof McpOAuthConnectionService>[0];
        gate?: ReturnType<typeof fakeAuthGate>;
        features?: ConstructorParameters<typeof McpOAuthConnectionService>[2];
        plan?: ReturnType<typeof allowAllPlanService>;
      } = {},
    ) =>
      new McpOAuthConnectionService(
        over.repo ?? repo(),
        over.gate ?? fakeAuthGate(),
        over.features ?? ALL_AREAS_ON,
        over.plan ?? allowAllPlanService(),
        { assertAnyShared },
      );

    const claims = (over: Partial<McpOAuthClaims> = {}): McpOAuthClaims => ({
      userId: person,
      clientId: APP,
      sessionKey: "a".repeat(64),
      claimedScopes: ["openid"],
      ...over,
    });

    const add = async (i: number, over: Partial<McpOAuthConnection> = {}) => {
      const id = uuid(n * 1000 + i);
      await repo().insert({
        id,
        userId: person,
        clientId: APP,
        clientName: "claude.example",
        sessionKey: String(i).padStart(64, "0"),
        scopes: [],
        createdAt: MADE,
        updatedAt: MADE,
        ...over,
      });
      return id;
    };

    const stored = (id: string) => repo().findOneByOrFail({ id });
    const audits = async (userId = person) =>
      (await ds.getRepository(AuditEvent).find({ where: { userId } })).map((a) => ({
        action: a.action,
        targetId: a.targetId,
        metadata: a.metadata,
      }));
    const activeSince = async (userId: string) =>
      (await ds.getRepository(UserProfile).findOneByOrFail({ userId })).lastActiveAt;
    const consents = async () =>
      (await ds.getRepository(Consent).find({ where: { userId: person } })).map((c) => ({
        kind: c.kind,
        version: c.version,
        targetId: c.targetId,
        withdrawnAt: c.withdrawnAt,
      }));

    const whileHeld = async <T>(
      statements: Array<[string, Array<unknown>]>,
      action: () => Promise<T>,
    ) => {
      const holder = ds.createQueryRunner();
      await holder.connect();
      await holder.startTransaction();
      try {
        for (const [sql, params] of statements) {
          await holder.query(sql, params);
        }
        let done = false;
        const result = action().then(
          (value) => ({ value, error: undefined }),
          (error: unknown) => ({ value: undefined, error }),
        );
        void result.then(() => {
          done = true;
        });
        let waiting = false;
        while (!done && !waiting) {
          const rows: Array<object> = await ds.query(
            `SELECT 1 FROM pg_stat_activity
             WHERE datname = current_database() AND wait_event_type = 'Lock'`,
          );
          waiting = rows.length > 0;
        }
        await holder.commitTransaction();
        return await result;
      } finally {
        if (holder.isTransactionActive) {
          await holder.rollbackTransaction();
        }
        await holder.release();
      }
    };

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
      n += 1;
      person = `user_oauth_rules_${n}`;
      beforeApproval = nothing;
      assertAnyShared = vi.fn(async (_userId: string) => {
        await beforeApproval();
        return ["budget" as const];
      });
    });

    afterEach(() => {
      vi.unstubAllEnvs();
    });

    describe("what the AI app is told", () => {
      it.each([
        ["mcp_disabled", "AI connections are temporarily unavailable."],
        ["client_not_allowed", "This AI app cannot connect to Flump."],
        ["account_deleted", "This Flump account has been deleted."],
        ["connect_ai_unavailable", "Connect AI is not available yet."],
        [
          "terms_not_accepted",
          "Open Flump to read our updated terms or privacy notice. This AI connection will work again once you have.",
        ],
        ["plus_required", "Flump Plus is needed to use Connect AI."],
      ])("says why an approved connection is refused: %s", async (code, message) => {
        await add(1, { sessionKey: "a".repeat(64), approvedAt: MADE });
        if (code === "mcp_disabled") {
          vi.stubEnv("MCP_ENABLED", "false");
        }
        if (code === "client_not_allowed") {
          vi.stubEnv("MCP_OAUTH_CLIENT_HOSTS", "chat.example");
        }
        const refusing = service({
          gate: fakeAuthGate({
            erased: code === "account_deleted" ? [person] : [],
            agreed: code === "terms_not_accepted" ? [] : "everyone",
          }),
          features: { isEnabled: async () => code !== "connect_ai_unavailable" },
          plan: code === "plus_required" ? noPlus() : allowAllPlanService(),
        });
        const error = await caught(refusing.resolve(claims()), AuthorizationError);
        expect({ code: error.code, message: error.message }).toEqual({ code, message });
      });

      it("asks for Connect AI and Plus for the person, and lets a Plus member read", async () => {
        const id = await add(1, {
          sessionKey: "a".repeat(64),
          approvedAt: MADE,
          allowProposals: true,
        });
        const isEnabled = vi.fn(async () => true);
        const isPlusEnforcedFor = vi.fn(async () => true);
        const getEntitlement = vi.fn(async () => ({
          plus: true,
          until: null,
          source: "manual" as const,
          shared: false,
        }));
        const plan = allowAllPlanService({ isPlusEnforcedFor, getEntitlement });
        expect(await service({ features: { isEnabled }, plan }).resolve(claims())).toEqual({
          userId: person,
          connectionId: id,
          allowProposals: true,
        });
        expect(isEnabled.mock.calls).toEqual([["connectAi", person]]);
        expect(isPlusEnforcedFor.mock.calls).toEqual([[person]]);
        expect(getEntitlement.mock.calls).toEqual([[person]]);
      });

      it("tells a waiting and a disconnected connection what to do next", async () => {
        const waiting = await caught(service().resolve(claims()), ConnectionNotApprovedError);
        expect(waiting.message).toBe("Open Flump, go to Connect AI and approve this connection.");
        await add(1, { sessionKey: "b".repeat(64), approvedAt: MADE, revokedAt: LATER });
        const gone = await caught(
          service().resolve(claims({ sessionKey: "b".repeat(64) })),
          AuthenticationError,
        );
        expect(gone.message).toBe(
          "This AI connection was disconnected in Flump. Connect again from your AI app, then approve it in Flump.",
        );
      });

      it("refuses a fourth live sign-in of one app, recording nothing", async () => {
        for (const i of [1, 2, 3]) {
          await add(i);
        }
        const error = await caught(service().resolve(claims()), AuthorizationError);
        expect({ code: error.code, message: error.message }).toEqual({
          code: "too_many_connections",
          message:
            "This account has too many AI connections. Open Flump, go to Connect AI and disconnect one you no longer use.",
        });
        expect(await repo().countBy({ userId: person })).toBe(3);
        expect(await audits()).toEqual([]);
      });
    });

    describe("recording a new connection", () => {
      it("keeps only scopes that are 1 to 64 plain characters", async () => {
        const longest = "s".repeat(64);
        const refused = ["", "!start", "end!", "two words", "s".repeat(65), "a,b"];
        await caught(
          service().resolve(
            claims({ claimedScopes: [...refused, "openid", longest, "a:b_c.d-9", "x"] }),
          ),
          ConnectionNotApprovedError,
        );
        const row = await repo().findOneByOrFail({ userId: person });
        expect(row.scopes).toEqual(["openid", longest, "a:b_c.d-9", "x"]);
        expect(await audits()).toEqual([
          {
            action: "mcp_connection.connected",
            targetId: row.id,
            metadata: { status: "pending" },
          },
        ]);
      });

      it("names the app by the first 128 characters of its host", async () => {
        const label = "a".repeat(60);
        const host = `${label}.${label}.${label}.example`;
        await caught(
          service().resolve(claims({ clientId: `https://${host}/c.json` })),
          ConnectionNotApprovedError,
        );
        // Two labels of 60 with their dots are 122 characters, so 6 of the third are kept.
        expect((await repo().findOneByOrFail({ userId: person })).clientName).toBe(
          `${label}.${label}.aaaaaa`,
        );
      });

      it("writes under the person's fence, waiting for a reset rather than failing", async () => {
        const seen: Array<ReturnType<typeof fencedRequest>> = [];
        const subscriber = {
          afterTransactionStart: () => {
            seen.push(fencedRequest());
          },
        };
        ds.subscribers.push(subscriber);
        try {
          await caught(service().resolve(claims()), ConnectionNotApprovedError);
        } finally {
          ds.subscribers.splice(ds.subscribers.indexOf(subscriber), 1);
        }
        expect(seen).toEqual([{ userId: person, held: 0, waitForLock: true }]);
      });

      it("finds the row another first call has just inserted, recording nothing more", async () => {
        const id = await add(1, { sessionKey: "a".repeat(64) });
        const real = repo();
        const findOne = vi
          .fn<typeof real.findOne>()
          .mockResolvedValueOnce(null)
          .mockImplementation((options) => real.findOne(options));
        await caught(
          service({
            repo: {
              findOne,
              manager: real.manager,
              createQueryBuilder: () => real.createQueryBuilder(),
              query: noQuery,
            },
          }).resolve(claims()),
          ConnectionNotApprovedError,
        );
        expect(findOne).toHaveBeenCalledTimes(2);
        expect((await repo().findBy({ userId: person })).map((r) => r.id)).toEqual([id]);
        expect(await audits()).toEqual([]);
      });

      it("fails when the row it inserted cannot be read back", async () => {
        const real = repo();
        const blind = service({
          repo: {
            findOne: async () => null,
            manager: real.manager,
            createQueryBuilder: () => real.createQueryBuilder(),
            query: noQuery,
          },
        });
        await expect(blind.resolve(claims())).rejects.toThrow(
          "mcp oauth connection missing after insert",
        );
      });
    });

    describe("usage", () => {
      it("counts on that connection alone and marks its person active at most once a day", async () => {
        const used = await add(1);
        const other = await add(2);
        const bystander = `${person}_other`;
        const long = hoursAgo(25);
        await ds.getRepository(UserProfile).save([
          { userId: person, currency: "GBP", lastActiveAt: long },
          { userId: bystander, currency: "GBP", lastActiveAt: long },
        ]);

        await service().recordRequest(used, 4);
        expect(await stored(used)).toMatchObject({ totalToolCalls: 4, updatedAt: MADE });
        expect(await stored(other)).toMatchObject({ totalToolCalls: 0, lastUsedAt: null });
        expect((await activeSince(person)).getTime()).toBeGreaterThan(hoursAgo(1).getTime());
        expect(await activeSince(bystander)).toEqual(long);

        const recent = hoursAgo(23);
        await ds.getRepository(UserProfile).update({ userId: person }, { lastActiveAt: recent });
        await service().recordRequest(used, 3);
        expect((await stored(used)).totalToolCalls).toBe(7);
        expect(await activeSince(person)).toEqual(recent);
      });
    });

    describe("the list", () => {
      it("pages newest first, then by id, with every field of each connection", async () => {
        const middle = await add(1, { createdAt: LATER });
        const oldest = await add(2, { createdAt: MADE });
        const tied = await add(3, { createdAt: LATER });
        const newest = await add(4, {
          clientId: "client_dcr",
          clientName: null,
          createdAt: LATEST,
          approvedAt: MADE,
          revokedAt: LATER,
          lastUsedAt: LATEST,
          updatedAt: LATER,
          totalToolCalls: 9,
          allowProposals: true,
        });

        const ids: Array<string> = [];
        let cursor: string | null | undefined;
        do {
          const page = await service().listPage(person, {
            limit: 1,
            cursor: cursor ?? undefined,
          });
          ids.push(...page.items.map((i) => i.id));
          cursor = page.nextCursor;
        } while (cursor && ids.length < 9);
        expect(ids).toEqual([newest, tied, middle, oldest]);

        const { items } = await service().listPage(person, { limit: 1 });
        expect(items).toEqual([
          {
            id: newest,
            clientId: "client_dcr",
            clientName: null,
            status: "revoked",
            allowProposals: true,
            lastUsedAt: LATEST,
            totalToolCalls: 9,
            createdAt: LATEST,
            approvedAt: MADE,
            revokedAt: LATER,
            updatedAt: LATER,
          },
        ]);
      });
    });

    describe("approving", () => {
      it("records the consent and the approval against the connection", async () => {
        const id = await add(1);
        const item = await service().approve(person, id);
        expect(item).toMatchObject({ id, status: "approved", clientName: "claude.example" });
        expect(await audits()).toEqual([
          { action: "mcp_connection.approved", targetId: id, metadata: {} },
        ]);
        expect(await consents()).toEqual([
          { kind: "ai_access", version: "oauth-read", targetId: id, withdrawnAt: null },
        ]);
        expect(assertAnyShared.mock.calls).toEqual([[person]]);
      });

      it("answers an approved connection as it is, without asking what is shared", async () => {
        const id = await add(1, { approvedAt: MADE });
        expect(await service().approve(person, id)).toMatchObject({ id, approvedAt: MADE });
        expect(assertAnyShared).not.toHaveBeenCalled();
      });

      it("keeps the first approval when another one lands at the same moment", async () => {
        const id = await add(1);
        beforeApproval = async () => {
          await repo().update({ id }, { approvedAt: LATER });
        };
        expect(await service().approve(person, id)).toMatchObject({
          id,
          status: "approved",
          approvedAt: LATER,
        });
        expect(await audits()).toEqual([]);
        expect(await consents()).toEqual([]);
      });

      it("answers with the connection when it is disconnected just after approval", async () => {
        const id = await add(1);
        const real = repo();
        const findOne = vi
          .fn<typeof real.findOne>()
          .mockImplementationOnce((options) => real.findOne(options))
          .mockImplementationOnce(async (options) => {
            await real.update({ id }, { revokedAt: LATER });
            return real.findOne(options);
          });
        const item = await service({
          repo: {
            findOne,
            manager: real.manager,
            createQueryBuilder: () => real.createQueryBuilder(),
            query: noQuery,
          },
        }).approve(person, id);
        expect(item).toMatchObject({ id, status: "revoked", revokedAt: LATER });
        expect((await audits()).map((a) => a.action)).toEqual(["mcp_connection.approved"]);
      });

      it("refuses when the connection is disconnected at the same moment", async () => {
        const id = await add(1);
        beforeApproval = async () => {
          await repo().update({ id }, { revokedAt: LATER });
        };
        const error = await caught(service().approve(person, id), ConflictException);
        expect(error.getResponse()).toEqual(REVOKED);
        expect(await stored(id)).toMatchObject({ approvedAt: null, revokedAt: LATER });
        expect(await audits()).toEqual([]);
        expect(await consents()).toEqual([]);
      });

      it("answers 404 when the connection is erased at the same moment", async () => {
        const id = await add(1);
        beforeApproval = async () => {
          await repo().delete({ id });
        };
        const error = await caught(service().approve(person, id), NotFoundException);
        expect(error.getResponse()).toEqual(NOT_FOUND);
        expect(await consents()).toEqual([]);
      });
    });

    describe("changing and disconnecting", () => {
      it("says why each change is refused, changing nothing", async () => {
        const waiting = await add(1);
        const revoked = await add(2, { approvedAt: MADE, revokedAt: LATER });
        const approved = await add(3, { approvedAt: MADE });
        const tries: Array<[() => Promise<object>, object]> = [
          [() => service().approve(person, uuid(1)), NOT_FOUND],
          [() => service().approve(person, revoked), REVOKED],
          [() => service().setAllowProposals(person, uuid(1), true), NOT_FOUND],
          [() => service().setAllowProposals(person, revoked, true), REVOKED],
          [() => service().setAllowProposals(person, waiting, true), NOT_APPROVED],
          [() => service().setAllowProposals(person, approved, true, new Date(+MADE + 1)), STALE],
          [() => service().setAllowProposals(person, approved, true, new Date(+MADE - 1)), STALE],
          [() => service().revoke(person, uuid(1)), NOT_FOUND],
        ];
        for (const [attempt, response] of tries) {
          await expect(attempt()).rejects.toMatchObject({ response });
        }
        const rows = await repo().find({ where: { userId: person }, order: { id: "ASC" } });
        expect(rows.map((r) => [r.id, r.allowProposals, r.updatedAt])).toEqual([
          [waiting, false, MADE],
          [revoked, false, MADE],
          [approved, false, MADE],
        ]);
        expect(await audits()).toEqual([]);
      });

      it("changes only that connection, against the version it was read at", async () => {
        const id = await add(1, { approvedAt: MADE });
        const other = await add(2, { approvedAt: MADE });
        const item = await service().setAllowProposals(person, id, true, new Date(MADE));
        expect(item).toMatchObject({ id, allowProposals: true });
        expect(await stored(other)).toMatchObject({ allowProposals: false, updatedAt: MADE });
        expect(await audits()).toEqual([
          {
            action: "mcp_connection.proposals_changed",
            targetId: id,
            metadata: { allowStaging: true },
          },
        ]);
      });

      it("waits for a disconnect in progress, then refuses the change", async () => {
        const id = await add(1, { approvedAt: MADE });
        const { error } = await whileHeld(
          [[`UPDATE "mcp_oauth_connections" SET "revoked_at" = $2 WHERE "id" = $1`, [id, LATER]]],
          () => service().setAllowProposals(person, id, true),
        );
        expect(error).toMatchObject({ response: REVOKED });
        expect((await stored(id)).allowProposals).toBe(false);
        expect(await audits()).toEqual([]);
      });

      it("waits for another disconnect and keeps its time", async () => {
        const id = await add(1, { approvedAt: MADE });
        const { value } = await whileHeld(
          [[`UPDATE "mcp_oauth_connections" SET "revoked_at" = $2 WHERE "id" = $1`, [id, LATER]]],
          () => service().revoke(person, id),
        );
        expect(value).toEqual({ success: true });
        expect((await stored(id)).revokedAt).toEqual(LATER);
        expect(await audits()).toEqual([]);
      });
    });
  },
);
