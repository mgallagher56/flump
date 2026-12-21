/**
 * @jest-environment node
 */
/**
 * The fixture server's MCP connection tokens (E12 S16): list, create, revoke and context pack
 * checked against `@flump/api-contract`.
 */
import { createHash, randomBytes } from "node:crypto";
import {
  AiDataAccessResponse,
  ContextPackResponse,
  CreateMcpTokenResponse,
  ErrorResponse,
  etagFor,
  McpTokenListResponse,
  RevokeMcpTokenResponse,
} from "@flump/api-contract";
import { stringField } from "./parse-body";
import { startFixtureServer } from "./server";
import type { FixtureServer } from "./server";
import { newSigningKey } from "./tokens";

const signingKey = newSigningKey();
const CLIENT_ID = "client_e2e_mcp";
const REDIRECT = "flump://auth/callback";
const NOW = Date.UTC(2026, 10, 25, 12, 0, 0);

let server: FixtureServer;

beforeEach(async () => {
  server = await startFixtureServer({ port: 0, clientId: CLIENT_ID, now: () => NOW, signingKey });
});

afterEach(async () => {
  await server.close();
});

async function signedIn() {
  const verifier = randomBytes(32).toString("base64url");
  const challenge = createHash("sha256").update(verifier).digest("base64url");
  const query = new URLSearchParams({
    client_id: CLIENT_ID,
    redirect_uri: REDIRECT,
    response_type: "code",
    provider: "authkit",
    code_challenge: challenge,
    code_challenge_method: "S256",
    state: "s",
  });
  const authRes = await fetch(`${server.origin}/user_management/authorize?${query.toString()}`, {
    redirect: "manual",
  });
  const location = authRes.headers.get("location");
  const code = location ? new URL(location).searchParams.get("code") : null;
  if (!code) {
    throw new Error("Missing auth code");
  }
  const tokenRes = await fetch(`${server.origin}/user_management/authenticate`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      client_id: CLIENT_ID,
      code,
      code_verifier: verifier,
      grant_type: "authorization_code",
    }),
  });
  const accessToken = stringField(await tokenRes.json(), "access_token");
  return (path: string, init: RequestInit = {}) => {
    const headers = new Headers(init.headers);
    headers.set("authorization", `Bearer ${accessToken}`);
    headers.set("content-type", "application/json");
    return fetch(`${server.origin}/v1${path}`, { ...init, headers });
  };
}

describe("fixture server MCP token routes", () => {
  it("lists, creates (once), revokes and resets tokens, and serves context pack", async () => {
    const api = await signedIn();

    const empty = await api("/mcp-tokens");
    expect(empty.status).toBe(200);
    expect(McpTokenListResponse.parse(await empty.json())).toEqual([]);

    // Nothing is shared with AI yet: no token and no summary (owner, 20 Dec 2026).
    const refused = await api("/mcp-tokens", {
      method: "POST",
      body: JSON.stringify({ name: "Claude Desktop", expiryDays: 90 }),
    });
    expect(refused.status).toBe(409);
    expect(ErrorResponse.parse(await refused.json()).code).toBe("ai_data_access_required");
    expect((await api("/mcp-tokens/context-pack?anonymize=true")).status).toBe(409);

    const read = AiDataAccessResponse.parse(await (await api("/ai-data-access")).json());
    expect(read).toEqual({ dataSets: [], showPersonalDetails: false, version: 0, updatedAt: null });
    const shared = await api("/ai-data-access", {
      method: "PUT",
      body: JSON.stringify({ dataSets: ["budget"], showPersonalDetails: false, version: 0 }),
    });
    expect(shared.status).toBe(200);
    const saved = AiDataAccessResponse.parse(await shared.json());
    expect(saved.version).toBe(1);
    expect(shared.headers.get("etag")).toBe(etagFor(saved.updatedAt ?? ""));
    // A save against the old version, or an old If-Match, is refused.
    const staleBody = await api("/ai-data-access", {
      method: "PUT",
      body: JSON.stringify({ dataSets: [], showPersonalDetails: false, version: 0 }),
    });
    expect(staleBody.status).toBe(409);
    const staleMatch = await api("/ai-data-access", {
      method: "PUT",
      headers: { "if-match": etagFor("2026-01-01T00:00:00.000Z") },
      body: JSON.stringify({ dataSets: [], showPersonalDetails: false, version: 1 }),
    });
    expect(staleMatch.status).toBe(412);

    const bad = await api("/mcp-tokens", {
      method: "POST",
      body: JSON.stringify({ name: "  " }),
    });
    expect(bad.status).toBe(400);
    ErrorResponse.parse(await bad.json());

    const createdRes = await api("/mcp-tokens", {
      method: "POST",
      body: JSON.stringify({ name: "Claude Desktop", expiryDays: 90, allowStaging: true }),
    });
    expect(createdRes.status).toBe(201);
    const created = CreateMcpTokenResponse.parse(await createdRes.json());
    expect(created.scopes).toContain("write:stage");

    const listedRes = await api("/mcp-tokens");
    const listed = McpTokenListResponse.parse(await listedRes.json());
    expect(listed).toHaveLength(1);
    expect(listed[0]?.id).toBe(created.id);
    expect(listed[0]?.isRevoked).toBe(false);

    const revokeRes = await api(`/mcp-tokens/${created.id}`, { method: "DELETE" });
    expect(revokeRes.status).toBe(200);
    expect(RevokeMcpTokenResponse.parse(await revokeRes.json())).toEqual({ success: true });

    const afterRevoke = McpTokenListResponse.parse(await (await api("/mcp-tokens")).json());
    expect(afterRevoke[0]?.isRevoked).toBe(true);

    const packRes = await api("/mcp-tokens/context-pack?anonymize=false");
    expect(packRes.status).toBe(200);
    const pack = ContextPackResponse.parse(await packRes.json());
    expect(pack.pack.metadata.isAnonymized).toBe(false);
    expect(pack.markdown).toContain("Anonymised: no");
  });
});
