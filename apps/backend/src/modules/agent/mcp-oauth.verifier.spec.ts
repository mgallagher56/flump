import { createHash } from "node:crypto";
import { AuthenticationError } from "@flump/mcp";
import { Logger } from "@nestjs/common";
import { generateKeyPair, SignJWT } from "jose";
import type { JWTPayload, JWTVerifyGetKey } from "jose";
import { beforeAll, describe, expect, it } from "vite-plus/test";
import { WorkOsJwtVerifier } from "../../auth/workos-jwt.verifier";
import { MCP_OAUTH_CLOCK_TOLERANCE_SECONDS, McpOAuthJwtVerifier } from "./mcp-oauth.verifier";

const ISSUER = "https://flump-test.authkit.example";
const RESOURCE = "https://api.flump.example/mcp";
const WEB_CLIENT = "client_web_app";
const CIMD = "https://claude.example/oauth/client-metadata.json";

// ES256 keys are quick to make: one signing pair and one foreign pair for the whole file.
const keys = Promise.all([generateKeyPair("ES256"), generateKeyPair("ES256")]);
const jwksOf = async (): Promise<JWTVerifyGetKey> => {
  const [{ publicKey }] = await keys;
  return async () => publicKey;
};

const now = () => Math.floor(Date.now() / 1000);

/**
 * A token as AuthKit issues one for the MCP resource, with any claim overridden. A claim set to
 * undefined is left out of the token (JSON drops it).
 */
async function sign(
  overrides: JWTPayload = {},
  opts: { foreign?: boolean; alg?: string } = {},
): Promise<string> {
  const [real, foreign] = await keys;
  return new SignJWT({
    iss: ISSUER,
    aud: RESOURCE,
    sub: "user_01OAUTH",
    sid: "authorization_01ABC",
    client_id: CIMD,
    scope: "openid offline_access",
    iat: now(),
    exp: now() + 300,
    ...overrides,
  })
    .setProtectedHeader({ alg: opts.alg ?? "ES256", typ: "at+jwt" })
    .sign((opts.foreign ? foreign : real).privateKey);
}

const b64 = (o: Record<string, string | number>) =>
  Buffer.from(JSON.stringify(o)).toString("base64url");

async function verifier() {
  return new McpOAuthJwtVerifier({
    jwks: await jwksOf(),
    issuer: ISSUER,
    audience: RESOURCE,
    webClientId: WEB_CLIENT,
  });
}

/** The refusal of `token`: an AuthenticationError, with whether it was marked genuine. */
async function refusal(token: string) {
  const error = await (await verifier()).verify(token).then(
    () => null,
    (error_: unknown) => error_,
  );
  if (!(error instanceof AuthenticationError)) {
    throw new Error("expected an AuthenticationError");
  }
  return { message: error.message, genuine: error.genuine };
}

const REFUSED = "This sign-in has expired or is not valid. Connect again.";

describe("McpOAuthJwtVerifier", () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it("accepts an AuthKit token for the MCP resource and maps it to the WorkOS user id", async () => {
    const claims = await (await verifier()).verify(await sign());
    expect(claims).toEqual({
      // The same id a web session resolves to: WorkOsJwtVerifier also returns `sub` as the id.
      userId: "user_01OAUTH",
      clientId: CIMD,
      sessionKey: createHash("sha256").update("authorization_01ABC").digest("hex"),
      claimedScopes: ["openid", "offline_access"],
      issuedAt: expect.any(Date),
    });
  });

  it("reads scopes from scp when there is no scope string, and the client from azp", async () => {
    const claims = await (
      await verifier()
    ).verify(
      await sign({ scope: undefined, scp: ["flump:propose", 7], client_id: undefined, azp: "c_1" }),
    );
    expect(claims.claimedScopes).toEqual(["flump:propose"]);
    expect(claims.clientId).toBe("c_1");
  });

  it("refuses a token for another audience, or with none", async () => {
    expect(await refusal(await sign({ aud: "https://other.example/mcp" }))).toEqual({
      message: REFUSED,
      genuine: false,
    });
    expect((await refusal(await sign({ aud: undefined }))).genuine).toBe(false);
    // A prefix or a trailing slash is another audience: compared exactly.
    expect((await refusal(await sign({ aud: `${RESOURCE}/` }))).message).toBe(REFUSED);
  });

  it("refuses another issuer", async () => {
    expect((await refusal(await sign({ iss: "https://evil.authkit.example" }))).genuine).toBe(
      false,
    );
  });

  it("refuses a token expired for more than the 30 second clock tolerance, as genuine", async () => {
    expect(MCP_OAUTH_CLOCK_TOLERANCE_SECONDS).toBe(30);
    expect(await refusal(await sign({ exp: now() - 32 }))).toEqual({
      message: REFUSED,
      genuine: true,
    });
  });

  it("accepts a token expired within the clock tolerance, and one valid from just ahead", async () => {
    const v = await verifier();
    await expect(v.verify(await sign({ exp: now() - 25 }))).resolves.toMatchObject({
      userId: "user_01OAUTH",
    });
    await expect(v.verify(await sign({ nbf: now() + 25 }))).resolves.toMatchObject({
      userId: "user_01OAUTH",
    });
  });

  it("refuses a token that is not valid yet, and one with no expiry", async () => {
    expect((await refusal(await sign({ nbf: now() + 120 }))).message).toBe(REFUSED);
    expect((await refusal(await sign({ exp: undefined }))).message).toBe(REFUSED);
  });

  it("refuses an AI agent identity (sub_profile ai_agent), and accepts a person", async () => {
    expect((await refusal(await sign({ sub_profile: "ai_agent" }))).genuine).toBe(false);
    await expect(
      (await verifier()).verify(await sign({ sub_profile: "user" })),
    ).resolves.toMatchObject({ userId: "user_01OAUTH" });
  });

  it("refuses alg none, an HMAC algorithm and a foreign key, never as genuine", async () => {
    const payload = b64({ iss: ISSUER, aud: RESOURCE, sub: "u", sid: "s", exp: now() + 60 });
    expect(await refusal(`${b64({ alg: "none" })}.${payload}.`)).toEqual({
      message: REFUSED,
      genuine: false,
    });
    expect((await refusal(`${b64({ alg: "HS256" })}.${payload}.c2ln`)).genuine).toBe(false);
    expect((await refusal(await sign({}, { foreign: true }))).genuine).toBe(false);
    // A foreign key's token that has also expired is still not genuine: the signature fails first.
    expect((await refusal(await sign({ exp: now() - 60 }, { foreign: true }))).genuine).toBe(false);
  });

  it("refuses a token with no sid, no sub or no client id", async () => {
    for (const missing of ["sid", "sub"]) {
      expect((await refusal(await sign({ [missing]: undefined }))).message, missing).toBe(REFUSED);
    }
    expect((await refusal(await sign({ sid: "" }))).message).toBe(REFUSED);
    expect((await refusal(await sign({ client_id: undefined }))).message).toBe(REFUSED);
    expect((await refusal(await sign({ client_id: "x".repeat(513) }))).message).toBe(REFUSED);
    // 512 characters is the longest client id kept.
    await expect(
      (await verifier()).verify(await sign({ client_id: "x".repeat(512) })),
    ).resolves.toMatchObject({ clientId: "x".repeat(512) });
  });

  it("refuses a token issued to Flump's own web app client", async () => {
    expect((await refusal(await sign({ client_id: WEB_CLIENT }))).message).toBe(REFUSED);
  });
});

// The worst case: both share one issuer and one key set (WORKOS_ISSUER set to the AuthKit domain).
const webVerifier = async () =>
  new WorkOsJwtVerifier({
    jwks: await jwksOf(),
    issuer: ISSUER,
    clientId: WEB_CLIENT,
    allowedAlgs: ["ES256"],
    refusedAudiences: [RESOURCE],
  });

describe("token confusion between web sessions and MCP OAuth tokens", () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it("refuses a web session token at /mcp: it has no audience and the web client id", async () => {
    const session = await sign({ aud: undefined, client_id: WEB_CLIENT, scope: undefined });
    // The same token is a good web session.
    await expect((await webVerifier()).verify(session)).resolves.toMatchObject({
      id: "user_01OAUTH",
    });
    expect((await refusal(session)).message).toBe(REFUSED);
    // Even with the MCP audience added, the web client id is refused at /mcp.
    expect((await refusal(await sign({ client_id: WEB_CLIENT }))).message).toBe(REFUSED);
  });

  it("refuses an MCP OAuth token at the web API, even with the web client id", async () => {
    const mcpToken = await sign();
    await expect((await verifier()).verify(mcpToken)).resolves.toMatchObject({
      userId: "user_01OAUTH",
    });
    await expect((await webVerifier()).verify(mcpToken)).rejects.toThrow("invalid token");
    // The audience alone refuses it: here the client id would have passed the web check.
    await expect(
      (await webVerifier()).verify(await sign({ client_id: WEB_CLIENT })),
    ).rejects.toThrow("invalid token");
    await expect(
      (await webVerifier()).verify(await sign({ client_id: WEB_CLIENT, aud: [RESOURCE, "x"] })),
    ).rejects.toThrow("invalid token");
  });
});
