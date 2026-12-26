import "reflect-metadata";
import { setTimeout as delay } from "node:timers/promises";
import type { AiDataSet } from "@flump/api-contract";
import { AuthenticationError, AuthorizationError, ConnectionNotApprovedError } from "@flump/mcp";
import { ConflictException, HttpException, Logger, NotFoundException } from "@nestjs/common";
import { DataSource, IsNull, MoreThan, Not } from "typeorm";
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
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { cliDataSourceOptions } from "../../data-source.options";
import { AuditEvent } from "../../entities/audit-event.entity";
import { Consent } from "../../entities/consent.entity";
import { McpOAuthConnection } from "../../entities/mcp-oauth-connection.entity";
import { McpSignInApproval } from "../../entities/mcp-sign-in-approval.entity";
import { McpSignInPerson } from "../../entities/mcp-sign-in-person.entity";
import type { FeatureStatesService } from "../../features/feature-states.service";
import { AiAppSignInEndedError, InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { allowAllPlanService } from "../../testing/billingDeps";
import { caught } from "../../testing/caught";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { fakeAuthGate } from "../../testing/fake-auth-gate";
import { ALL_AREAS_ON } from "../../testing/feature-states";
import { must } from "../../testing/must";
import { aiDataAccessRequiredException } from "../ai-data-access/ai-data-access.service";
import { deleteUnusedSignInPeople } from "../privacy/ai-app-sign-in-people";
import {
  endRevokedAiAppAuthorizations,
  retryAiAppAuthorizations,
} from "../privacy/end-ai-app-authorizations";
import type { CimdFetch } from "./cimd-client-name";
import {
  connectionStatus,
  McpOAuthConnectionService,
  notApprovedMessage,
} from "./mcp-oauth-connection.service";
import type { McpOAuthClaims } from "./mcp-oauth.verifier";
import { McpSignInService } from "./mcp-sign-in.service";

/** Issued well after a disconnect or an end recorded just now. */
const later = () => new Date(Date.now() + 10 * 60_000);

// AI apps connected through Flump sign-in against real Postgres: a new connection recorded waiting
// for approval, approval with its consent, revocation of every
// sign-in of an app that holds while AuthKit still issues tokens, the caps and the client host
// allow-list, the gates a token gets, the IDOR-safe list, approve, change and revoke, and usage. Same throwaway-database rules as migrations.integration.spec.ts (this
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
    const aiDataAccess = {
      assertAnyShared: vi.fn(async () => {
        if (shared.dataSets.length === 0) {
          throw aiDataAccessRequiredException();
        }
        return shared.dataSets;
      }),
    };
    let gate = fakeAuthGate();
    let identity = new InMemoryIdentityAdapter();

    const service = (
      overrides: {
        features?: Pick<FeatureStatesService, "isEnabled">;
        plan?: ReturnType<typeof allowAllPlanService>;
        cimdFetch?: CimdFetch;
      } = {},
    ) =>
      new McpOAuthConnectionService(
        ds.getRepository(McpOAuthConnection),
        gate,
        overrides.features ?? ALL_AREAS_ON,
        overrides.plan ?? allowAllPlanService(),
        aiDataAccess,
        identity,
        overrides.cimdFetch,
      );

    const claims = (over: Partial<McpOAuthClaims> = {}): McpOAuthClaims => ({
      userId: person,
      clientId: CIMD,
      sessionKey: "a".repeat(64),
      claimedScopes: ["openid", "offline_access"],
      issuedAt: new Date(),
      ...over,
    });

    beforeAll(async () => {
      Logger.overrideLogger(false);
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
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
      identity = new InMemoryIdentityAdapter();
      aiDataAccess.assertAnyShared.mockClear();
      shared.dataSets = [...budgetOnly];
    });

    const rows = () =>
      ds
        .getRepository(McpOAuthConnection)
        .find({ where: { userId: person }, order: { createdAt: "ASC" } });
    const audits = () =>
      ds.getRepository(AuditEvent).find({ where: { userId: person }, order: { createdAt: "ASC" } });
    const consents = () => ds.getRepository(Consent).find({ where: { userId: person } });

    /**
     * AuthKit as seen on 24 Dec 2026: every sign-in of an app carries the id of one consent, until
     * that consent is ended.
     */
    const signIn = (clientId = CIMD) => {
      const ended = identity.endedAuthorizations.filter(
        (e) => e.userId === person && e.clientId === clientId,
      ).length;
      return claims({ clientId, sessionKey: String(ended).repeat(64) });
    };
    const only = async () => must((await rows())[0], "row");

    /** The first call of a new authorization: refused as waiting, its row's id returned. */
    const connect = async (c: McpOAuthClaims = claims()): Promise<string> => {
      const error = await caught(service().resolve(c), ConnectionNotApprovedError);
      expect(error.message).toBe(notApprovedMessage());
      const row = must(
        (await rows()).find((r) => r.clientId === c.clientId && r.sessionKey === c.sessionKey),
        "row",
      );
      return row.id;
    };
    /** A connection the person has approved. */
    const connectApproved = async (c: McpOAuthClaims = claims()): Promise<string> => {
      const id = await connect(c);
      await service().approve(person, id);
      return id;
    };

    it("records a new connection as waiting, refusing it, with no consent yet", async () => {
      const id = await connect(claims({ claimedScopes: ["openid", "flump:propose"] }));
      const [row] = await rows();
      expect(row).toMatchObject({
        id,
        clientId: CIMD,
        clientName: "claude.example",
        scopes: ["openid", "flump:propose"],
        approvedAt: null,
        allowProposals: false,
        revokedAt: null,
      });
      expect((await audits()).map((a) => [a.action, a.targetId])).toEqual([
        ["mcp_connection.connected", id],
      ]);
      expect(await consents()).toEqual([]);
      // Still waiting on the next call: refused again, no second row.
      await caught(service().resolve(claims()), ConnectionNotApprovedError);
      expect(await rows()).toHaveLength(1);
    });

    it("lets an approved connection read and propose changes, ignoring any scope the token claims", async () => {
      const id = await connect();
      const approved = await service().approve(person, id);
      expect(approved).toMatchObject({ id, status: "approved", allowProposals: true });
      expect(approved.approvedAt).toBeInstanceOf(Date);
      expect((await audits()).map((a) => a.action)).toEqual([
        "mcp_connection.connected",
        "mcp_connection.approved",
      ]);
      expect((await consents()).map((c) => [c.kind, c.targetId, c.withdrawnAt])).toEqual([
        ["ai_access", id, null],
      ]);
      // What it may do comes from the approval: a claimed scope adds nothing.
      await expect(
        service().resolve(claims({ claimedScopes: ["flump:propose", "write:stage"] })),
      ).resolves.toEqual({ userId: person, connectionId: id, allowProposals: true });
    });

    it("approves once: a second approval keeps the first and records nothing", async () => {
      const id = await connectApproved();
      const before = must((await rows())[0], "row").approvedAt;
      await service().approve(person, id);
      expect(must((await rows())[0], "row").approvedAt).toEqual(before);
      expect(await consents()).toHaveLength(1);
      expect(await audits()).toHaveLength(2);
    });

    it("refuses approval while nothing is shared, leaving the connection waiting", async () => {
      const id = await connect();
      shared.dataSets = [];
      const error = await caught(service().approve(person, id), ConflictException);
      expect(error.getResponse()).toMatchObject({ code: "ai_data_access_required" });
      expect(must((await rows())[0], "row").approvedAt).toBeNull();
      expect(await consents()).toEqual([]);
    });

    it("keeps an approved connection working after the person shares nothing", async () => {
      const id = await connectApproved();
      shared.dataSets = [];
      await expect(service().resolve(claims())).resolves.toMatchObject({ connectionId: id });
    });

    it("usage does not move the version", async () => {
      const id = await connectApproved();
      const before = must((await rows())[0], "row").updatedAt;
      await service().recordRequest(id, 2);
      expect(must((await rows())[0], "row").updatedAt).toEqual(before);
    });

    it("keeps two first calls at once to one waiting row", async () => {
      const results = await Promise.allSettled([
        service().resolve(claims()),
        service().resolve(claims()),
      ]);
      for (const r of results) {
        expect(r.status === "rejected" && r.reason instanceof ConnectionNotApprovedError).toBe(
          true,
        );
      }
      expect(await rows()).toHaveLength(1);
      expect(await audits()).toHaveLength(1);
    });

    it("makes a new waiting connection for a new sign-in of an approved app", async () => {
      const first = await connectApproved();
      const other = await connect(claims({ sessionKey: "b".repeat(64) }));
      expect(other).not.toBe(first);
      expect((await rows()).map((r) => connectionStatus(r))).toEqual(["approved", "pending"]);
    });

    it("refuses a revoked connection while AuthKit still issues its tokens, as genuine", async () => {
      const id = await connectApproved();
      await expect(service().revoke(person, id)).resolves.toEqual({ success: true });
      const error = await caught(service().resolve(claims()), AuthenticationError);
      expect(error.genuine).toBe(true);
      expect(error.message).toContain("disconnected in Flump");
      expect(must((await rows())[0], "row").revokedAt).toBeInstanceOf(Date);
      expect((await audits()).map((a) => a.action)).toEqual([
        "mcp_connection.connected",
        "mcp_connection.approved",
        "mcp_connection.revoked",
      ]);
      expect((await consents())[0]?.withdrawnAt).toBeInstanceOf(Date);
      // Approving a disconnected connection is refused.
      const conflict = await caught(service().approve(person, id), ConflictException);
      expect(conflict.getResponse()).toMatchObject({ code: "connection_revoked" });
    });

    it("revokes every sign-in of the app, and a later sign-in waits for approval again", async () => {
      const a = await connectApproved();
      const b = await connectApproved(claims({ sessionKey: "b".repeat(64) }));
      const other = await connectApproved(
        claims({ clientId: "https://chat.example/c.json", sessionKey: "c".repeat(64) }),
      );
      await service().revoke(person, a);
      const byId = new Map((await rows()).map((r) => [r.id, connectionStatus(r)]));
      expect([byId.get(a), byId.get(b), byId.get(other)]).toEqual([
        "revoked",
        "revoked",
        "approved",
      ]);
      const open = (await consents()).filter((c) => c.withdrawnAt === null).map((c) => c.targetId);
      expect(open).toEqual([other]);
      // Never made live again: the next sign-in of the app is a new connection, waiting.
      const next = await connect(claims({ sessionKey: "d".repeat(64) }));
      expect(next).not.toBe(a);
      await caught(service().resolve(claims({ sessionKey: "b".repeat(64) })), AuthenticationError);
    });

    it("revokes once: a second revoke keeps the first time and records nothing", async () => {
      const id = await connectApproved();
      await service().revoke(person, id);
      const before = must((await rows())[0], "row").revokedAt;
      await service().revoke(person, id);
      expect(must((await rows())[0], "row").revokedAt).toEqual(before);
      expect(await audits()).toHaveLength(3);
    });

    describe("signing in again after a disconnect", () => {
      const CHAT = "https://chat.example/c.json";

      it("makes a new connection that waits for approval, while the old token stays refused", async () => {
        const old = signIn();
        const first = await connectApproved(old);
        await service().revoke(person, first);
        expect(identity.endedAuthorizations).toEqual([{ userId: person, clientId: CIMD }]);
        const row = await only();
        expect(row.authorizationEndedAt).toBeInstanceOf(Date);

        const second = await connect(signIn());
        expect(second).not.toBe(first);
        expect((await rows()).map((r) => connectionStatus(r))).toEqual(["revoked", "pending"]);
        await caught(service().resolve(old), AuthenticationError);
        // The old token never ends the new sign-in.
        expect(identity.endedAuthorizations).toHaveLength(1);
      });

      it("connects, is disconnected, and connects again with the same account", async () => {
        const before = signIn();
        const first = await connectApproved(before);
        await expect(service().resolve(before)).resolves.toMatchObject({ connectionId: first });
        await service().revoke(person, first);

        const after = signIn();
        const second = await connectApproved(after);
        await expect(service().resolve(after)).resolves.toMatchObject({ connectionId: second });
        await caught(service().resolve(before), AuthenticationError);
      });

      it("disconnects even when WorkOS fails, and the refused call of a later sign-in tries again", async () => {
        const id = await connectApproved(signIn());
        identity.endAuthorizationsFailure = new Error("outage");
        await expect(service().revoke(person, id)).resolves.toEqual({ success: true });
        expect(await only()).toMatchObject({
          revokedAt: expect.any(Date),
          authorizationEndedAt: null,
        });
        await caught(service().resolve({ ...signIn(), issuedAt: later() }), AuthenticationError);
        expect((await only()).authorizationEndedAt).toBeNull();

        identity.endAuthorizationsFailure = null;
        await caught(service().resolve({ ...signIn(), issuedAt: later() }), AuthenticationError);
        expect((await only()).authorizationEndedAt).toBeInstanceOf(Date);
        await connect(signIn());
      });

      it("tries again every day for an app that never calls again, until WorkOS confirms", async () => {
        const id = await connectApproved(signIn());
        identity.endAuthorizationsFailure = new Error("outage");
        await service().revoke(person, id);
        const retry = () =>
          retryAiAppAuthorizations({ connections: ds.getRepository(McpOAuthConnection), identity });
        await retry();
        expect((await only()).authorizationEndedAt).toBeNull();
        identity.endAuthorizationsFailure = null;
        await retry();
        await retry();
        expect((await only()).authorizationEndedAt).toBeInstanceOf(Date);
        expect(identity.endedAuthorizations).toEqual([{ userId: person, clientId: CIMD }]);
      });

      it("frees an app disconnected before this was recorded, asking WorkOS once for many calls", async () => {
        const id = await connectApproved(signIn());
        await ds
          .getRepository(McpOAuthConnection)
          .update({ id }, { revokedAt: new Date("2026-12-24T01:36:00.000Z") });
        const { updatedAt } = await only();
        const old = signIn();
        const one = service();
        await Promise.all([1, 2, 3].map(() => caught(one.resolve(old), AuthenticationError)));
        expect(identity.endedAuthorizations).toHaveLength(1);
        expect((await only()).updatedAt).toEqual(updatedAt);
        await connect(signIn());
      });

      it("leaves the app alone while another sign-in of it is connected, and other apps always", async () => {
        const stale = await connectApproved(claims({ sessionKey: "e".repeat(64) }));
        await ds.getRepository(McpOAuthConnection).update({ id: stale }, { revokedAt: new Date() });
        const live = await connectApproved(claims({ sessionKey: "f".repeat(64) }));
        const other = await connectApproved(signIn(CHAT));
        await caught(
          service().resolve(claims({ sessionKey: "e".repeat(64) })),
          AuthenticationError,
        );
        expect(identity.endedAuthorizations).toEqual([]);

        await service().revoke(person, live);
        expect(identity.endedAuthorizations).toEqual([{ userId: person, clientId: CIMD }]);
        const byId = new Map((await rows()).map((r) => [r.id, r.authorizationEndedAt]));
        expect(byId.get(stale)).toBeInstanceOf(Date);
        expect(byId.get(live)).toBeInstanceOf(Date);
        expect(byId.get(other)).toBeNull();
      });

      it("a token from before the disconnect ends nothing, as a newer sign-in may not have called yet", async () => {
        const old = signIn();
        const id = await connectApproved(old);
        identity.endAuthorizationsFailure = new Error("answer lost");
        await service().revoke(person, id);
        identity.endAuthorizationsFailure = null;
        await caught(service().resolve(old), AuthenticationError);
        await caught(service().resolve({ ...old, issuedAt: null }), AuthenticationError);
        expect(identity.endedAuthorizations).toEqual([]);
      });

      it("ends the authorization again when a later sign-in still carries the ended one", async () => {
        const first = signIn();
        const id = await connectApproved(first);
        await service().revoke(person, id);
        // Within the clock tolerance the token may still be from before.
        await caught(service().resolve({ ...first, issuedAt: new Date() }), AuthenticationError);
        expect(identity.endedAuthorizations).toHaveLength(1);
        await caught(service().resolve({ ...first, issuedAt: later() }), AuthenticationError);
        expect(identity.endedAuthorizations).toHaveLength(2);
        expect((await only()).revokedAt).toBeInstanceOf(Date);
      });

      it("asks WorkOS nothing for a second disconnect, or a stale read of an authorization ended again since", async () => {
        const first = signIn();
        const id = await connectApproved(first);
        await service().revoke(person, id);
        await service().revoke(person, id);
        expect(identity.endedAuthorizations).toHaveLength(1);
        await endRevokedAiAppAuthorizations(
          { connections: ds.getRepository(McpOAuthConnection), identity },
          person,
          { clientId: CIMD, again: { id, endedAt: new Date("2026-12-24T01:00:00.000Z") } },
        );
        expect(identity.endedAuthorizations).toHaveLength(1);
      });

      it("a disconnect during a refused call still ends the sign-in it disconnects", async () => {
        const stale = await connectApproved(claims({ sessionKey: "e".repeat(64) }));
        await ds.getRepository(McpOAuthConnection).update({ id: stale }, { revokedAt: new Date() });
        const live = await connectApproved(claims({ sessionKey: "f".repeat(64) }));
        const one = service();
        await Promise.all([
          caught(
            one.resolve(claims({ sessionKey: "e".repeat(64), issuedAt: later() })),
            AuthenticationError,
          ),
          one.revoke(person, live),
        ]);
        expect(identity.endedAuthorizations.length).toBeGreaterThanOrEqual(1);
        expect((await rows()).every((r) => r.authorizationEndedAt)).toBe(true);
      });

      it("asks WorkOS nothing for another person's connection (404)", async () => {
        const id = await connectApproved(signIn());
        await caught(service().revoke("user_someone_else", id), NotFoundException);
        expect(identity.endedAuthorizations).toEqual([]);
      });
    });

    const approvals = () => ds.getRepository(McpSignInApproval);
    const people = async () =>
      (await ds.getRepository(McpSignInPerson).find()).map((row) => row.id);
    const peopleAge = () =>
      ds.query("UPDATE mcp_sign_in_people SET created_at = now() - interval '2 minutes'");
    const lastSignIn = () => must(identity.finishedSignIns.at(-1), "sign-in").person.id;

    const signedIn = (over: Partial<McpOAuthClaims> = {}): McpOAuthClaims => {
      const userId = over.userId ?? lastSignIn();
      return claims({ sessionKey: userId.replaceAll("-", "").repeat(2), ...over, userId });
    };

    const refused = async (c: McpOAuthClaims) =>
      expect((await caught(service().resolve(c), AuthenticationError)).message).toBe(
        "This sign-in has ended. Connect Flump again from your AI app.",
      );

    const signInService = (overrides: Parameters<typeof service>[0] = {}) =>
      new McpSignInService(
        approvals(),
        identity,
        overrides.features ?? ALL_AREAS_ON,
        overrides.plan ?? allowAllPlanService(),
        aiDataAccess,
      );

    const expire = (seconds = 1) =>
      approvals().update({ userId: person }, { expiresAt: new Date(Date.now() - seconds * 1000) });

    const usable = () => approvals().countBy({ userId: person, expiresAt: MoreThan(new Date()) });

    const refusal = async (attempt: Promise<unknown>) => {
      const error = await caught(attempt, HttpException);
      expect(await usable()).toBe(0);
      const body: unknown = error.getResponse();
      const code = typeof body === "object" && body !== null && "code" in body && body.code;
      return [error.getStatus(), code || null];
    };

    const press = async (clientId = CIMD) => {
      const answer = await signInService().approve(person, { externalAuthId: "01ABC", clientId });
      expect(answer).toEqual({ redirectUrl: identity.signInRedirect });
      return signedIn({ clientId });
    };
    const idOf = async (c: McpOAuthClaims) =>
      must((await service().resolve(c)).connectionId, "connection");

    describe("approved during the sign-in (owner, 25 Dec 2026)", () => {
      beforeEach(async () => {
        vi.stubEnv("MCP_OAUTH_ENABLED", "true");
        vi.stubEnv("MCP_OAUTH_ISSUER", "https://signin.example.test");
        vi.stubEnv("MCP_RESOURCE_URL", "https://api.flump.test/mcp");
        identity.aiAppSignIns = true;
        await ds.getRepository(McpSignInPerson).createQueryBuilder().delete().execute();
        await ds.getRepository(McpOAuthConnection).createQueryBuilder().delete().execute();
      });
      afterEach(() => vi.unstubAllEnvs());

      it("finishes the sign-in as nobody we know, and the app's first call reads at once", async () => {
        const mine = await press();
        expect(identity.finishedSignIns).toEqual([
          {
            externalAuthId: "01ABC",
            person: { id: mine.userId, email: `${mine.userId}@ai-sign-in.flump.io` },
          },
        ]);
        expect(JSON.stringify(identity.finishedSignIns)).not.toContain(person);
        expect(await rows()).toEqual([]);
        expect(await consents()).toEqual([]);
        const access = await service().resolve(mine);
        const row = await only();
        expect(row).toMatchObject({ signInId: mine.userId, clientName: "claude.example" });
        expect(access).toEqual({ userId: person, connectionId: row.id, allowProposals: true });
        expect(new Set((await audits()).map((a) => `${a.action} ${a.targetId}`))).toEqual(
          new Set([`mcp_connection.connected ${row.id}`, `mcp_connection.approved ${row.id}`]),
        );
        expect((await consents()).map((c) => [c.kind, c.version, c.targetId])).toEqual([
          ["ai_access", "oauth-read-propose", row.id],
        ]);
        expect(await approvals().countBy({ userId: person })).toBe(0);
        expect(await service().resolve(mine)).toEqual(access);
        expect(await people()).toEqual([mine.userId]);
      });

      it("refuses a sign-in nobody approved, and records nothing for it", async () => {
        await refused(signedIn({ userId: "0b8d1c52-1f5e-4a53-9f7e-0c4ff7a4d1b2" }));
        expect(
          await ds.getRepository(McpOAuthConnection).countBy({ signInId: Not(IsNull()) }),
        ).toBe(0);
      });

      it("an approval lets in nothing that signed in the ordinary way", async () => {
        await press();
        await connect(claims());
      });

      it("a link that names another app never lets in the app that signed in, and ends there", async () => {
        const named = await press("https://other.example/client.json");
        await refused({ ...named, clientId: CIMD });
        expect(await approvals().countBy({ userId: person })).toBe(0);
        expect(identity.deletedSignInPeople).toEqual([named.userId]);
        await refused(named);
        expect(await rows()).toEqual([]);
      });

      it("one sign-in lets in one app under one authorization", async () => {
        const mine = await press();
        await service().resolve(mine);
        await refused({ ...mine, clientId: "https://other.example/client.json" });
        await refused({ ...mine, sessionKey: "f".repeat(64) });
        expect(await service().resolve(mine)).toMatchObject({ allowProposals: true });
      });

      it("a sign-in left open is not let in by the next one of the same app", async () => {
        const left = await press();
        await expire();
        const mine = await press();
        await refused(left);
        expect(await service().resolve(mine)).toMatchObject({ allowProposals: true });
        await refused(left);
      });

      it("connecting again ends the earlier connection of that app, and of no other app", async () => {
        const other = await press("https://other.example/client.json");
        await service().resolve(other);
        const first = await press();
        const firstId = await idOf(first);
        const second = await press();
        expect(await service().resolve(first)).toMatchObject({ connectionId: firstId });
        const secondId = await idOf(second);
        const error = await caught(service().resolve(first), AuthenticationError);
        expect(error.message).toContain("disconnected in Flump");
        expect(identity.deletedSignInPeople).toEqual([first.userId]);
        expect((await rows()).filter((r) => r.revokedAt).map((r) => r.id)).toEqual([firstId]);
        expect((await consents()).filter((c) => c.withdrawnAt).map((c) => c.targetId)).toEqual([
          firstId,
        ]);
        expect(await idOf(second)).toBe(secondId);
        expect(await service().resolve(other)).toMatchObject({ allowProposals: true });
      });

      it("takes the place of a connection from before, whose authorization is then ended", async () => {
        identity.aiAppSignIns = false;
        const id = await connectApproved();
        identity.aiAppSignIns = true;
        await service().resolve(await press());
        expect((await rows()).map((r) => [r.id === id, r.revokedAt === null])).toEqual([
          [true, false],
          [false, true],
        ]);
        await endRevokedAiAppAuthorizations(
          { connections: ds.getRepository(McpOAuthConnection), identity },
          person,
        );
        expect(identity.endedAuthorizations).toEqual([{ userId: person, clientId: CIMD }]);
      });

      it("lets two first calls at once both through, on one row", async () => {
        const mine = await press();
        const both = await Promise.all([service().resolve(mine), service().resolve(mine)]);
        expect(both[0]).toEqual(both[1]);
        expect(await rows()).toHaveLength(1);
        expect(await consents()).toHaveLength(1);
      });

      it("lasts ten minutes", async () => {
        const mine = await press();
        const { expiresAt } = await approvals().findOneByOrFail({ userId: person });
        const left = expiresAt.getTime() - Date.now();
        expect(left).toBeGreaterThan(9 * 60_000);
        expect(left).toBeLessThanOrEqual(10 * 60_000);
        await expire();
        await refused(mine);
      });

      it("refuses past ten live connections and keeps the approval for when one is gone", async () => {
        for (let i = 0; i < 10; i += 1) {
          await service().resolve(await press(`client_${i}`));
        }
        const mine = await press();
        const error = await caught(service().resolve(mine), AuthorizationError);
        expect(error.message).toContain("too many AI connections");
        await service().revoke(person, (await only()).id);
        expect(await service().resolve(mine)).toMatchObject({ allowProposals: true });
      });

      it("a disconnect ends the app's sign-in and cancels an approval not used yet", async () => {
        const mine = await press();
        const id = await idOf(mine);
        const unused = await press();
        const other = await press("https://other.example/client.json");
        await service().revoke(person, id);
        expect(identity.deletedSignInPeople).toEqual([mine.userId]);
        await peopleAge();
        await deleteUnusedSignInPeople({ db: ds, identity });
        expect(identity.deletedSignInPeople).toEqual([mine.userId, unused.userId]);
        expect(identity.endedAuthorizations).toEqual([]);
        expect(await people()).toEqual([other.userId]);
        await refused(unused);
        await caught(service().resolve(mine), AuthenticationError);
        expect(identity.endedAuthorizations).toEqual([]);
        expect(await service().resolve(await press())).toMatchObject({ allowProposals: true });
      });

      it("the data stays shut when WorkOS cannot be told, and the next run tells it", async () => {
        const mine = await press();
        const id = await idOf(mine);
        identity.deleteSignInPersonFailure = new Error("outage");
        await service().revoke(person, id);
        await caught(service().resolve(mine), AuthenticationError);
        expect(await people()).toEqual([mine.userId]);
        identity.deleteSignInPersonFailure = null;
        await peopleAge();
        await deleteUnusedSignInPeople({ db: ds, identity });
        expect(identity.deletedSignInPeople).toEqual([mine.userId]);
        expect(await people()).toEqual([]);
      });

      it("deletes the person of an approval never used, once it is over by a minute", async () => {
        const mine = await press();
        await peopleAge();
        await deleteUnusedSignInPeople({ db: ds, identity });
        await expire(30);
        await deleteUnusedSignInPeople({ db: ds, identity });
        expect(identity.deletedSignInPeople).toEqual([]);
        await expire(61);
        await deleteUnusedSignInPeople({ db: ds, identity });
        expect(identity.deletedSignInPeople).toEqual([mine.userId]);
      });

      it("does not forget a person WorkOS may be about to make", async () => {
        const mine = await press();
        await approvals().delete({ userId: person });
        await deleteUnusedSignInPeople({ db: ds, identity });
        expect(await people()).toEqual([mine.userId]);
        await peopleAge();
        await deleteUnusedSignInPeople({ db: ds, identity });
        expect(await people()).toEqual([]);
      });

      it("lets a disconnect finish when WorkOS never answers", async () => {
        const id = await idOf(await press());
        identity.deleteAiAppSignInPerson = () => delay(60_000, undefined, { ref: false });
        await expect(service().revoke(person, id)).resolves.toEqual({ success: true });
      }, 15_000);

      const input = { externalAuthId: "01ABC", clientId: CIMD };

      it("finishes nothing for a person or an app that could not connect", async () => {
        const plan = allowAllPlanService({
          isPlusEnforcedFor: async () => true,
          getEntitlement: async () => ({ plus: false, until: null, source: null, shared: false }),
        });
        expect(await refusal(signInService({ plan }).approve(person, input))).toEqual([
          403,
          "plus_required",
        ]);
        const features = { isEnabled: async () => false };
        expect(await refusal(signInService({ features }).approve(person, input))).toEqual([
          403,
          "connect_ai_unavailable",
        ]);
        vi.stubEnv("MCP_ENABLED", "false");
        expect(await refusal(press())).toEqual([403, "connect_ai_unavailable"]);
        vi.stubEnv("MCP_ENABLED", "true");
        vi.stubEnv("MCP_OAUTH_CLIENT_HOSTS", "chatgpt.example");
        expect(await refusal(press())).toEqual([403, "client_not_allowed"]);
        vi.stubEnv("MCP_OAUTH_CLIENT_HOSTS", "");
        shared.dataSets = [];
        expect(await refusal(press())).toEqual([409, "ai_data_access_required"]);
        expect(identity.finishedSignIns).toEqual([]);
        expect(await people()).toEqual([]);
      });

      it("is not there without the environment of its own, or while OAuth is off", async () => {
        identity.aiAppSignIns = false;
        expect(await refusal(press())).toEqual([404, null]);
        identity.aiAppSignIns = true;
        vi.stubEnv("MCP_OAUTH_ENABLED", "false");
        expect(await refusal(press())).toEqual([404, null]);
      });

      it("approves nothing when the sign-in cannot be finished", async () => {
        identity.finishSignInFailure = new AiAppSignInEndedError(404);
        expect(await refusal(press())).toEqual([410, "sign_in_expired"]);
        identity.finishSignInFailure = new Error("outage");
        expect(await refusal(press())).toEqual([503, null]);
      });

      it("sends nobody anywhere but the sign-in service", async () => {
        for (const url of [
          "https://evil.test/",
          "https://signin.example.test.evil.test/",
          "nonsense",
        ]) {
          identity.signInRedirect = url;
          expect(await refusal(press())).toEqual([503, null]);
          await refused(signedIn());
        }
      });
    });

    it("never lists, approves, changes or revokes another person's connection (404)", async () => {
      const id = await connect();
      const owner = person;
      const list = await service().listPage("user_someone_else", { limit: 10 });
      expect(list.items).toEqual([]);
      await caught(service().approve("user_someone_else", id), NotFoundException);
      await caught(service().revoke("user_someone_else", id), NotFoundException);
      await caught(
        service().revoke(owner, "00000000-0000-4000-8000-000000000000"),
        NotFoundException,
      );
      expect(await rows()).toMatchObject([{ approvedAt: null, revokedAt: null }]);
      expect(await consents()).toEqual([]);
    });

    it("lists the person's connections newest first, without the authorization key", async () => {
      const first = await connectApproved();
      const second = await connect(
        claims({ clientId: "client_01DCR", sessionKey: "c".repeat(64) }),
      );
      await service().revoke(person, first);
      const page = await service().listPage(person, { limit: 10 });
      expect(page.nextCursor).toBeNull();
      expect(page.items.map((i) => i.id)).toEqual([second, first]);
      expect(page.items[0]).toMatchObject({
        clientId: "client_01DCR",
        clientName: null,
        status: "pending",
        allowProposals: false,
        approvedAt: null,
        revokedAt: null,
      });
      expect(page.items[1]).toMatchObject({ status: "revoked" });
      expect(Object.keys(page.items[0] ?? {})).not.toContain("sessionKey");
    });

    it("counts tool calls and the time of last use", async () => {
      const id = await connectApproved();
      await service().recordRequest(id, 2);
      await service().recordRequest(id, 3);
      const [row] = await rows();
      expect(row?.totalToolCalls).toBe(5);
      expect(row?.lastUsedAt).toBeInstanceOf(Date);
    });

    it("caps live connections at 3 per app and 10 per person, counting none disconnected", async () => {
      for (const key of ["1", "2", "3"]) {
        await connect(claims({ sessionKey: key.repeat(64) }));
      }
      const perApp = await caught(
        service().resolve(claims({ sessionKey: "4".repeat(64) })),
        AuthorizationError,
      );
      expect(perApp.code).toBe("too_many_connections");
      expect(await rows()).toHaveLength(3);
      // A disconnected app no longer counts.
      await service().revoke(person, must((await rows())[0], "row").id);
      await connect(claims({ sessionKey: "4".repeat(64) }));
      // Revoking one sign-in revoked all three of that app. Per person: 9 more apps reach 10.
      expect((await rows()).filter((r) => !r.revokedAt)).toHaveLength(1);
      for (let i = 0; i < 9; i += 1) {
        await connect(claims({ clientId: `client_${i}`, sessionKey: `${i}`.repeat(64) }));
      }
      const perPerson = await caught(
        service().resolve(claims({ clientId: "client_x", sessionKey: "x".repeat(64) })),
        AuthorizationError,
      );
      expect(perPerson.code).toBe("too_many_connections");
      expect((await rows()).filter((r) => !r.revokedAt)).toHaveLength(10);
    });

    it("refuses outright an app whose host is not on MCP_OAUTH_CLIENT_HOSTS, recording nothing", async () => {
      const saved = process.env.MCP_OAUTH_CLIENT_HOSTS;
      process.env.MCP_OAUTH_CLIENT_HOSTS = "chat.example";
      try {
        for (const clientId of [CIMD, "client_01DCR"]) {
          const error = await caught(service().resolve(claims({ clientId })), AuthorizationError);
          expect(error.code).toBe("client_not_allowed");
        }
        expect(await rows()).toEqual([]);
        // On the list: recorded, waiting, named from its metadata document.
        const cimdFetch = vi.fn(
          async () =>
            new Response(
              JSON.stringify({ client_id: "https://chat.example/c.json", client_name: "Chat App" }),
            ),
        );
        await caught(
          service({ cimdFetch }).resolve(claims({ clientId: "https://chat.example/c.json" })),
          ConnectionNotApprovedError,
        );
        expect(cimdFetch).toHaveBeenCalledTimes(1);
        expect(await rows()).toMatchObject([{ clientName: "Chat App", approvedAt: null }]);
      } finally {
        if (saved === undefined) {
          delete process.env.MCP_OAUTH_CLIENT_HOSTS;
        } else {
          process.env.MCP_OAUTH_CLIENT_HOSTS = saved;
        }
      }
    });

    it("never fetches a client's metadata document without an allow-list", async () => {
      const cimdFetch = vi.fn();
      await caught(service({ cimdFetch }).resolve(claims()), ConnectionNotApprovedError);
      expect(cimdFetch).not.toHaveBeenCalled();
      expect(must((await rows())[0], "row").clientName).toBe("claude.example");
    });

    it("refuses an erased account without making a connection", async () => {
      gate = fakeAuthGate({ erased: [person] });
      const error = await caught(service().resolve(claims()), AuthorizationError);
      expect(error.code).toBe("account_deleted");
      expect(await rows()).toEqual([]);
    });

    it("tells a waiting or disconnected connection so before the terms and plan checks", async () => {
      await connect();
      const noPlus = allowAllPlanService({
        isPlusEnforcedFor: async () => true,
        getEntitlement: async () => ({ plus: false, until: null, source: null, shared: false }),
      });
      gate = fakeAuthGate({ agreed: [] });
      await caught(service({ plan: noPlus }).resolve(claims()), ConnectionNotApprovedError);
      gate = fakeAuthGate();
      await service().revoke(person, must((await rows())[0], "row").id);
      gate = fakeAuthGate({ agreed: [] });
      await caught(service({ plan: noPlus }).resolve(claims()), AuthenticationError);
    });

    it("applies the token gates to an approved connection: terms, Connect AI rollout and Flump Plus", async () => {
      await connectApproved();
      gate = fakeAuthGate({ agreed: [] });
      expect((await caught(service().resolve(claims()), AuthorizationError)).code).toBe(
        "terms_not_accepted",
      );
      gate = fakeAuthGate();
      const off = { isEnabled: async () => false };
      expect(
        (await caught(service({ features: off }).resolve(claims()), AuthorizationError)).code,
      ).toBe("connect_ai_unavailable");
      const noPlus = allowAllPlanService({
        isPlusEnforcedFor: async () => true,
        getEntitlement: async () => ({ plus: false, until: null, source: null, shared: false }),
      });
      expect(
        (await caught(service({ plan: noPlus }).resolve(claims()), AuthorizationError)).code,
      ).toBe("plus_required");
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
