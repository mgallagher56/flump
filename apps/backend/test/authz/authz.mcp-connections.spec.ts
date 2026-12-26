import "reflect-metadata";
import {
  etagFor,
  McpConnectionListResponse,
  McpConnectionResponse,
  OAuthProtectedResourceResponse,
} from "@flump/api-contract";
import type { JWTPayload } from "jose";
import request from "supertest";
import { IsNull, Not } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { createTestJwks } from "../../src/auth/testing/test-jwks";
import { TOKEN_VERIFIER } from "../../src/auth/token-verifier";
import { WorkOsJwtVerifier } from "../../src/auth/workos-jwt.verifier";
import { AiDataAccess } from "../../src/entities/ai-data-access.entity";
import { AuditEvent } from "../../src/entities/audit-event.entity";
import { Consent } from "../../src/entities/consent.entity";
import { McpOAuthConnection } from "../../src/entities/mcp-oauth-connection.entity";
import { McpSignInApproval } from "../../src/entities/mcp-sign-in-approval.entity";
import {
  InMemoryIdentityAdapter,
  USER_IDENTITY_ADAPTER,
} from "../../src/identity/identity.adapter";
import { MCP_OAUTH_KEYS } from "../../src/modules/agent/mcp-oauth.verifier";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { must } from "../../src/testing/must";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, MISSING_ID, shareWithAi, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

/**
 * OAuth sign-in for AI apps (owner, 20 Dec 2026), real AppModule on real Postgres, with OAuth on
 * and the worst case for token confusion: AuthKit MCP tokens and web sessions share one issuer and
 * one key set. Covers the discovery routes, the 401 challenge, an OAuth token at /mcp making a
 * connection that waits for approval, approval, the connections
 * list and revoke (web and phone sessions only, IDOR-safe), and that neither kind of token is
 * accepted where the other belongs.
 */
const dbMode = resolveDbTestMode(process.env);
const RESOURCE = "https://api.flump.test/mcp";
const METADATA_URL = "https://api.flump.test/.well-known/oauth-protected-resource/mcp";
const CIMD = "https://claude.example/oauth/client-metadata.json";

describe.skipIf(dbMode === "skip")("authz: mcp-connections and MCP OAuth (real Postgres)", () => {
  let h: AuthzHarness;
  let jwt: Awaited<ReturnType<typeof createTestJwks>>;
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" | "public" = "idor") =>
    exercised.add(`${key}:${kind}`);

  const identity = new InMemoryIdentityAdapter();
  const signIn = { externalAuthId: "01SIGNIN", clientId: CIMD };

  const connections = () => h.dataSource.getRepository(McpOAuthConnection);

  /** An AuthKit access token for the MCP resource, signed with the same keys as web sessions. */
  const oauthToken = (sub: string, claims: JWTPayload = {}) =>
    jwt.sign({
      sub,
      aud: RESOURCE,
      sid: `authorization_${sub}`,
      client_id: CIMD,
      scope: "openid offline_access",
      ...claims,
    });

  const initialize = {
    jsonrpc: "2.0",
    id: 1,
    method: "initialize",
    params: {
      protocolVersion: "2025-03-26",
      capabilities: {},
      clientInfo: { name: "authz-oauth-test", version: "0.0.0" },
    },
  };
  const mcp = (authorization?: string, message: object = initialize) => {
    let req = request(h.app.getHttpServer())
      .post("/mcp")
      .set("Accept", "application/json, text/event-stream")
      .set("Content-Type", "application/json");
    if (authorization !== undefined) {
      req = req.set("Authorization", authorization);
    }
    return req.send(message);
  };

  /**
   * What /mcp tells the app in the handshake: the approval message for a waiting connection, none
   * for an approved one. The handshake itself succeeds for both.
   */
  const instructionsFor = async (authorization: string): Promise<string | undefined> => {
    const res = await mcp(authorization);
    expect(res.status).toBe(200);
    const data = res.text.split("\n").find((line: string) => line.startsWith("data: "));
    const { result }: { result: { serverInfo: { name: string }; instructions?: string } } =
      JSON.parse(data?.slice("data: ".length) ?? "{}");
    expect(result.serverInfo.name).toBe("flump-finance-mcp");
    return result.instructions;
  };
  const WAITING =
    "Open Flump, go to Connect AI (http://localhost:5173/app/settings?tab=connect-ai) and approve this connection. Then start a new chat here.";

  /** A's connection, made by A's AI app calling /mcp once: it waits for approval. */
  const connectA = async () => {
    expect(await instructionsFor(`Bearer ${await oauthToken(USER_A)}`)).toBe(WAITING);
    return connections().findOneByOrFail({ userId: USER_A });
  };

  /** A's connection, approved by A in Flump. */
  const connectApprovedA = async () => {
    const row = await connectA();
    const res = await h.call("post", `/mcp-connections/${row.id}/approve`, h.tokens.a, {});
    expect(res.status).toBe(200);
    return row;
  };

  beforeAll(async () => {
    jwt = await createTestJwks();
    identity.signInRedirect = `${jwt.issuer}/oauth2/continue`;
    h = await bootAuthzHarness({
      env: {
        MCP_OAUTH_ENABLED: "true",
        MCP_OAUTH_ISSUER: jwt.issuer,
        MCP_RESOURCE_URL: RESOURCE,
      },
      // As production wires it (auth.module.ts): the web session verifier refuses the MCP audience.
      overrides: (builder) =>
        builder
          .overrideProvider(TOKEN_VERIFIER)
          .useValue(
            new WorkOsJwtVerifier({
              jwks: jwt.jwks,
              issuer: jwt.issuer,
              refusedAudiences: [RESOURCE],
            }),
          )
          .overrideProvider(USER_IDENTITY_ADAPTER)
          .useValue(identity)
          .overrideProvider(MCP_OAUTH_KEYS)
          .useValue(jwt.jwks),
    });
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.spec === "mcp-connections")
      .flatMap(([key, row]) =>
        row.status === "public" ? [`${key}:public`] : [`${key}:authn`, `${key}:idor`],
      )
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  beforeEach(async () => {
    identity.aiAppSignIns = false;
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
    await shareWithAi(h.dataSource, [USER_A, USER_B]);
  });

  it("serves the protected resource metadata at the root and the path-suffixed forms", async () => {
    for (const path of [
      "/.well-known/oauth-protected-resource",
      "/.well-known/oauth-protected-resource/mcp",
      "/.well-known/oauth-protected-resource/v1/mcp",
    ]) {
      const res = await request(h.app.getHttpServer()).get(path);
      expect(res.status, path).toBe(200);
      expect(parseBody(OAuthProtectedResourceResponse, res.body)).toEqual({
        resource: RESOURCE,
        authorization_servers: [jwt.issuer],
        bearer_methods_supported: ["header"],
        scopes_supported: ["offline_access"],
      });
      ran(`GET ${path}`, "public");
    }
  });

  it("names the metadata in the 401 challenge from /mcp", async () => {
    const res = await mcp();
    expect(res.status).toBe(401);
    expect(res.headers["www-authenticate"]).toBe(
      `Bearer realm="flump-mcp", resource_metadata="${METADATA_URL}"`,
    );
  });

  it("an OAuth token at /mcp makes one waiting connection, which reads nothing until approved", async () => {
    const row = await connectA();
    expect(row).toMatchObject({
      clientId: CIMD,
      clientName: "claude.example",
      approvedAt: null,
      allowProposals: false,
      revokedAt: null,
    });
    // Still waiting: refused again, no second row, no consent.
    expect(await instructionsFor(`Bearer ${await oauthToken(USER_A)}`)).toBe(WAITING);
    expect(await connections().count()).toBe(1);
    expect(await h.dataSource.getRepository(Consent).countBy({ userId: USER_A })).toBe(0);
    const audit = await h.dataSource
      .getRepository(AuditEvent)
      .findOneByOrFail({ userId: USER_A, action: "mcp_connection.connected" });
    expect(audit.targetId).toBe(row.id);

    const approved = await h.call("post", `/mcp-connections/${row.id}/approve`, h.tokens.a, {});
    expect(approved.status).toBe(200);
    expect(parseBody(McpConnectionResponse, approved.body)).toMatchObject({
      id: row.id,
      status: "approved",
      allowProposals: true,
    });
    expect(await instructionsFor(`Bearer ${await oauthToken(USER_A)}`)).toBeUndefined();
    const consent = await h.dataSource
      .getRepository(Consent)
      .findOneByOrFail({ userId: USER_A, kind: "ai_access" });
    expect(consent.targetId).toBe(row.id);
    const listed = await h.call("get", "/mcp-connections", h.tokens.a);
    expect(parseBody(McpConnectionListResponse, listed.body)[0]).toMatchObject({
      status: "approved",
      totalToolCalls: 0,
    });
  });

  it("offers a waiting connection one tool that says to approve it, and no event stream", async () => {
    const waiting = `Bearer ${await oauthToken(USER_A)}`;
    const ask = async (method: string, params: object) =>
      (await mcp(waiting, { jsonrpc: "2.0", id: 2, method, params })).text;
    const list = await ask("tools/list", {});
    expect(list).toContain('"name":"approve_connection_in_flump"');
    expect(list.match(/"inputSchema"/g)).toHaveLength(1);
    const call = await ask("tools/call", { name: "list_accounts", arguments: {} });
    expect(call).toContain(`"content":[{"type":"text","text":"${WAITING}"}],"isError":true`);
    const stream = await request(h.app.getHttpServer())
      .get("/mcp")
      .set("Accept", "text/event-stream")
      .set("Authorization", waiting);
    expect([stream.status, stream.headers.allow]).toEqual([405, "POST"]);
  });

  it("limits a waiting connection's calls, and nobody else's", async () => {
    const waiting = `Bearer ${await oauthToken(USER_A)}`;
    const statuses: Array<number> = [];
    for (let i = 0; i < 61; i++) {
      statuses.push((await mcp(waiting)).status);
    }
    // 60 a minute, as for an approved connection; then the limit answers before any lookup.
    expect(statuses.slice(0, 60).every((status) => status === 200)).toBe(true);
    const limited = await mcp(waiting);
    expect([statuses[60], limited.status]).toEqual([429, 429]);
    expect(limited.body).toMatchObject({ error: "rate_limit_exceeded" });
    expect(Number(limited.headers["retry-after"])).toBeGreaterThan(0);
    // Another app of the same person, even under one sign-in id, has its own limit.
    const otherApp = await oauthToken(USER_A, { client_id: "client_other_app" });
    expect(await instructionsFor(`Bearer ${otherApp}`)).toBe(WAITING);
    // Same address, another person: their own limit, and no failed attempts held against them.
    expect(await instructionsFor(`Bearer ${await oauthToken(USER_B)}`)).toBe(WAITING);
  });

  it("refuses approval while the person shares nothing, leaving it waiting", async () => {
    const row = await connectA();
    await h.dataSource.getRepository(AiDataAccess).delete({ userId: USER_A });
    const res = await h.call("post", `/mcp-connections/${row.id}/approve`, h.tokens.a, {});
    expect(res.status).toBe(409);
    expect(res.body.code).toBe("ai_data_access_required");
    expect((await connections().findOneByOrFail({ id: row.id })).approvedAt).toBeNull();
  });

  it("a claimed flump:propose scope adds nothing: staging follows what Flump stored", async () => {
    await connectApprovedA();
    await connections().update({ userId: USER_A }, { allowProposals: false });
    const token = await oauthToken(USER_A, { scope: "openid offline_access flump:propose" });
    const res = await request(h.app.getHttpServer())
      .post("/mcp")
      .set("Accept", "application/json, text/event-stream")
      .set("Content-Type", "application/json")
      .set("Authorization", `Bearer ${token}`)
      .send({
        jsonrpc: "2.0",
        id: 2,
        method: "tools/call",
        params: { name: "get_import_status", arguments: { batchId: MISSING_ID } },
      });
    expect(res.status).toBe(200);
    expect(res.text).toContain("INSUFFICIENT_SCOPE");
  });

  it("refuses OAuth tokens for another audience, an AI agent identity, or that have expired", async () => {
    for (const token of [
      await oauthToken(USER_A, { aud: "https://other.example/mcp" }),
      await oauthToken(USER_A, { sub_profile: "ai_agent" }),
      await jwt.sign(
        { sub: USER_A, aud: RESOURCE, sid: "s", client_id: CIMD },
        { expiresIn: "-1m" },
      ),
      await jwt.foreignSign({ sub: USER_A, aud: RESOURCE, sid: "s", client_id: CIMD }),
    ]) {
      expect((await mcp(`Bearer ${token}`)).status).toBe(401);
    }
    expect(await connections().count()).toBe(0);
  });

  it("a web session token is refused at /mcp (no MCP audience)", async () => {
    for (const token of [h.tokens.a, h.tokens.b]) {
      expect((await mcp(`Bearer ${token}`)).status).toBe(401);
    }
    expect(await connections().count()).toBe(0);
  });

  it("an OAuth token is refused by the web API, so an AI app cannot widen its own access", async () => {
    const token = await oauthToken(USER_A);
    for (const [method, path] of [
      ["get", "/mcp-connections"],
      ["get", "/ai-data-access"],
      ["get", "/mcp-tokens"],
      ["get", "/user-profile"],
    ] as const) {
      expect((await h.call(method, path, token)).status, path).toBe(401);
    }
    const row = await connectA();
    expect((await h.call("delete", `/mcp-connections/${row.id}`, token)).status).toBe(401);
    // Nor can an AI app approve itself, which is what lets it read and propose.
    expect((await h.call("post", `/mcp-connections/${row.id}/approve`, token, {})).status).toBe(
      401,
    );
    expect(await connections().findOneByOrFail({ id: row.id })).toMatchObject({
      revokedAt: null,
      approvedAt: null,
      allowProposals: false,
    });
  });

  it("an OAuth token is refused by the local server's raw input route, recording nothing", async () => {
    const res = await request(h.app.getHttpServer())
      .get("/mcp/input")
      .set("Authorization", `Bearer ${await oauthToken(USER_A)}`);
    expect(res.status).toBe(401);
    // Refused before the token is resolved: no connection row, consent or audit event.
    expect(await connections().count()).toBe(0);
    expect(await h.dataSource.getRepository(AuditEvent).countBy({ userId: USER_A })).toBe(0);
  });

  describe("authentication (every mcp-connections route)", () => {
    const routes = [
      { key: "GET /mcp-connections", method: "get" as const, path: () => "/mcp-connections" },
      {
        key: "DELETE /mcp-connections/:id",
        method: "delete" as const,
        path: () => `/mcp-connections/${MISSING_ID}`,
      },
      {
        key: "POST /mcp-connections/:id/approve",
        method: "post" as const,
        path: () => `/mcp-connections/${MISSING_ID}/approve`,
        body: {},
      },
      {
        key: "POST /mcp-connections/sign-in",
        method: "post" as const,
        path: () => "/mcp-connections/sign-in",
        body: signIn,
      },
    ];

    it.each(routes.map((r) => [r.key, r] as const))(
      "%s: no, expired, dev-bypass and personal access tokens get 401",
      async (_key, route) => {
        const mint = await h.call("post", "/mcp-tokens", h.tokens.a, {
          name: "A agent",
          expiryDays: 30,
        });
        expect(mint.status).toBe(201);
        for (const token of [undefined, h.tokens.expired, h.tokens.dev, mint.body.rawToken]) {
          expect(
            (
              await h.call(
                route.method,
                route.path(),
                token,
                "body" in route ? route.body : undefined,
              )
            ).status,
          ).toBe(401);
        }
        ran(route.key, "authn");
      },
    );
  });

  it("GET /mcp-connections: each person lists only their own connections", async () => {
    const row = await connectA();
    const a = await h.call("get", "/mcp-connections", h.tokens.a);
    expect(a.status).toBe(200);
    const listed = parseBody(McpConnectionListResponse, a.body);
    expect(listed.map((c) => c.id)).toEqual([row.id]);
    expect(a.text).not.toContain(row.sessionKey);
    const b = await h.call("get", "/mcp-connections", h.tokens.b);
    expect(b.status).toBe(200);
    expect(b.body).toEqual([]);
    ran("GET /mcp-connections");
  });

  it("POST /mcp-connections/:id/approve: B gets A's as 404 and cannot approve it; A can", async () => {
    const row = await connectA();
    const asB = await h.call("post", `/mcp-connections/${row.id}/approve`, h.tokens.b, {});
    const missing = await h.call("post", `/mcp-connections/${MISSING_ID}/approve`, h.tokens.b, {});
    expect(asB.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(asB.body.code).toBe(missing.body.code);
    expect((await connections().findOneByOrFail({ id: row.id })).approvedAt).toBeNull();
    expect(await h.dataSource.getRepository(Consent).countBy({ userId: USER_B })).toBe(0);
    expect(await instructionsFor(`Bearer ${await oauthToken(USER_A)}`)).toBe(WAITING);
    const asA = await h.call("post", `/mcp-connections/${row.id}/approve`, h.tokens.a, {});
    expect(asA.status).toBe(200);
    expect(asA.headers.etag).toBe(etagFor(new Date(asA.body.updatedAt)));
    ran("POST /mcp-connections/:id/approve");
  });

  it("needs a recent sign-in to approve, not to list or disconnect", async () => {
    const approve = await h.call(
      "post",
      `/mcp-connections/${MISSING_ID}/approve`,
      h.tokens.stale,
      {},
    );
    expect([approve.status, approve.body.code]).toEqual([403, "recent_login_required"]);
    expect((await h.call("get", "/mcp-connections", h.tokens.stale)).status).toBe(200);
    expect((await h.call("delete", `/mcp-connections/${MISSING_ID}`, h.tokens.stale)).status).toBe(
      404,
    );
  });

  it("POST /mcp-connections/sign-in: B's approval signs B in and approves nothing of A's", async () => {
    identity.aiAppSignIns = true;
    const asB = await h.call("post", "/mcp-connections/sign-in", h.tokens.b, signIn);
    expect(asB.status).toBe(200);
    expect(asB.body).toEqual({ redirectUrl: identity.signInRedirect });
    const { person } = must(identity.finishedSignIns[0], "finished sign-in");
    expect(JSON.stringify(identity.finishedSignIns)).not.toContain(USER_B);
    const named = await h.call("post", "/mcp-connections/sign-in", h.tokens.b, {
      ...signIn,
      userId: USER_A,
    });
    expect(named.status).toBe(400);
    const stale = await h.call("post", "/mcp-connections/sign-in", h.tokens.stale, signIn);
    expect([stale.status, stale.body.code]).toEqual([403, "recent_login_required"]);
    expect((await mcp(`Bearer ${await oauthToken(MISSING_ID)}`)).status).toBe(401);
    expect(await instructionsFor(`Bearer ${await oauthToken(USER_A)}`)).toBe(WAITING);
    expect(await instructionsFor(`Bearer ${await oauthToken(person.id)}`)).toBeUndefined();
    const approved = await connections().findBy({ approvedAt: Not(IsNull()) });
    expect(approved.map((c) => c.userId)).toEqual([USER_B]);
    expect(await h.dataSource.getRepository(McpSignInApproval).count()).toBe(0);
    ran("POST /mcp-connections/sign-in");
  });

  it("DELETE /mcp-connections/:id: B gets A's as 404, A revokes, then A's AI app is refused", async () => {
    const row = await connectApprovedA();
    const asB = await h.call("delete", `/mcp-connections/${row.id}`, h.tokens.b);
    const missing = await h.call("delete", `/mcp-connections/${MISSING_ID}`, h.tokens.b);
    expect(asB.status).toBe(404);
    expect(missing.status).toBe(404);
    expect(asB.body.code).toBe(missing.body.code);
    expect((await connections().findOneByOrFail({ id: row.id })).revokedAt).toBeNull();
    expect(await instructionsFor(`Bearer ${await oauthToken(USER_A)}`)).toBeUndefined();

    const asA = await h.call("delete", `/mcp-connections/${row.id}`, h.tokens.a);
    expect(asA.status).toBe(200);
    expect(asA.body).toEqual({ success: true });
    // AuthKit would still issue tokens for this authorization: Flump refuses them.
    const after = await mcp(`Bearer ${await oauthToken(USER_A)}`);
    expect(after.status).toBe(401);
    expect(after.headers["www-authenticate"]).toContain("resource_metadata=");
    // A new sign-in from the app is a new connection that waits for approval again.
    const again = await oauthToken(USER_A, { sid: "authorization_again" });
    expect(await instructionsFor(`Bearer ${again}`)).toBe(WAITING);
    ran("DELETE /mcp-connections/:id");
  });
});
