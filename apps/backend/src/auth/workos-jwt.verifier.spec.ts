import { Logger } from "@nestjs/common";
import { generateKeyPair, SignJWT } from "jose";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { createTestJwks } from "./testing/test-jwks";
import { resolveWorkosIssuer, WorkOsJwtVerifier } from "./workos-jwt.verifier";

async function setup() {
  const t = await createTestJwks();
  return {
    t,
    verifier: new WorkOsJwtVerifier({ jwks: t.jwks, issuer: t.issuer }),
  };
}

const b64 = (o: object) => Buffer.from(JSON.stringify(o)).toString("base64url");

describe("WorkOsJwtVerifier", { timeout: 15_000 }, () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it("resolves a valid token to the authenticated user", async () => {
    const { t, verifier } = await setup();
    const token = await t.sign({ sub: "user_1", email: "a@b.co" });
    await expect(verifier.verify(token)).resolves.toEqual({
      id: "user_1",
      email: "a@b.co",
    });
  });

  it("leaves email undefined when the claim is absent", async () => {
    const { t, verifier } = await setup();
    const user = await verifier.verify(await t.sign({ sub: "user_1" }));
    expect(user.email).toBeUndefined();
  });

  it("passes a non-empty string sid through as sessionId", async () => {
    const { t, verifier } = await setup();
    const sid = `session_${"a1".repeat(6)}`;
    await expect(verifier.verify(await t.sign({ sub: "user_1", sid }))).resolves.toEqual({
      id: "user_1",
      sessionId: sid,
    });
  });

  it("leaves sessionId unset when sid is absent, empty or not a string", async () => {
    const { t, verifier } = await setup();
    for (const claims of [{}, { sid: "" }, { sid: 12_345 }, { sid: null }, { sid: ["s"] }]) {
      const user = await verifier.verify(await t.sign({ sub: "user_1", ...claims }));
      expect(user.id, JSON.stringify(claims)).toBe("user_1");
      expect(user.sessionId, JSON.stringify(claims)).toBeUndefined();
    }
  });

  it("keeps a one-character sid (the edge of the non-empty check)", async () => {
    const { t, verifier } = await setup();
    const user = await verifier.verify(await t.sign({ sub: "user_1", sid: "s" }));
    expect(user.sessionId).toBe("s");
  });

  it("rejects a token signed by a different key", async () => {
    const { t, verifier } = await setup();
    await expect(verifier.verify(await t.foreignSign({ sub: "user_1" }))).rejects.toThrow(
      "invalid token",
    );
  });

  it("rejects a wrong issuer", async () => {
    const { t, verifier } = await setup();
    const token = await t.sign({ sub: "user_1" }, { issuer: "https://evil.example/" });
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
  });

  it("rejects an expired token", async () => {
    const { t, verifier } = await setup();
    const token = await t.sign({ sub: "user_1" }, { expiresIn: "-1h" });
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
  });

  it("rejects a token that is not yet valid (future nbf)", async () => {
    const { t, verifier } = await setup();
    const token = await t.sign({ sub: "user_1" }, { notBefore: "1h" });
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
  });

  it("rejects a token with no sub", async () => {
    const { t, verifier } = await setup();
    const token = await t.sign({ sub: "user_1", email: "a@b.co" }, { noSub: true });
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
  });

  it("rejects a validly signed token with no exp", async () => {
    const { t, verifier } = await setup();
    const token = await t.sign({ sub: "user_1" }, { noExp: true });
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
  });

  it("rejects alg none", async () => {
    const { t, verifier } = await setup();
    const token = `${b64({ alg: "none", typ: "JWT" })}.${b64({
      sub: "user_1",
      iss: t.issuer,
      exp: Math.floor(Date.now() / 1000) + 3600,
    })}.`;
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
  });

  it("rejects HS256 signed with the public JWK material (algorithm confusion)", async () => {
    const { t, verifier } = await setup();
    const secret = new TextEncoder().encode(JSON.stringify(t.publicJwk));
    const token = await new SignJWT({ sub: "user_1" })
      .setProtectedHeader({ alg: "HS256", kid: t.kid })
      .setIssuer(t.issuer)
      .setExpirationTime("1h")
      .sign(secret);
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
  });

  it("rejects when the JWKS getter fails", async () => {
    const { t } = await setup();
    const verifier = new WorkOsJwtVerifier({
      jwks: async () => {
        throw new Error("network down");
      },
      issuer: t.issuer,
    });
    await expect(verifier.verify(await t.sign({ sub: "user_1" }))).rejects.toThrow("invalid token");
  });
});

describe("WorkOsJwtVerifier pinned issuer", { timeout: 15_000 }, () => {
  const CLIENT = "client_x";
  const BARE = "https://api.workos.com";
  const UM = `https://api.workos.com/user_management/${CLIENT}`;

  async function withEnv(env: Record<string, string | undefined>) {
    const t = await createTestJwks();
    const verifier = new WorkOsJwtVerifier({
      jwks: t.jwks,
      issuer: resolveWorkosIssuer(CLIENT, env),
    });
    return { t, verifier };
  }

  it("derives the single user_management issuer from the client id", () => {
    expect(resolveWorkosIssuer(CLIENT, {})).toBe(UM);
  });

  it("accepts the user_management issuer", async () => {
    const { t, verifier } = await withEnv({});
    await expect(
      verifier.verify(await t.sign({ sub: "u" }, { issuer: UM })),
    ).resolves.toBeDefined();
  });

  it("rejects the bare host issuer", async () => {
    const { t, verifier } = await withEnv({});
    await expect(verifier.verify(await t.sign({ sub: "u" }, { issuer: BARE }))).rejects.toThrow(
      "invalid token",
    );
  });

  it("rejects an issuer with a wrong client id", async () => {
    const { t, verifier } = await withEnv({});
    const wrong = "https://api.workos.com/user_management/client_other";
    await expect(verifier.verify(await t.sign({ sub: "u" }, { issuer: wrong }))).rejects.toThrow(
      "invalid token",
    );
  });

  it("WORKOS_ISSUER overrides the derived issuer exactly", async () => {
    const { t, verifier } = await withEnv({ WORKOS_ISSUER: " https://auth.example.com " });
    await expect(
      verifier.verify(await t.sign({ sub: "u" }, { issuer: "https://auth.example.com" })),
    ).resolves.toBeDefined();
    await expect(verifier.verify(await t.sign({ sub: "u" }, { issuer: UM }))).rejects.toThrow(
      "invalid token",
    );
  });

  it("an empty WORKOS_ISSUER falls back to the derived issuer", () => {
    expect(resolveWorkosIssuer(CLIENT, { WORKOS_ISSUER: "  " })).toBe(UM);
  });

  it.each([
    "not a url",
    "http://auth.example.com",
    "https://u:p@auth.example.com",
    "https://auth.example.com/?x=1",
    "https://auth.example.com/#f",
    "https://a.example, https://b.example",
  ])("an invalid WORKOS_ISSUER (%s) fails boot", (bad) => {
    expect(() => resolveWorkosIssuer(CLIENT, { WORKOS_ISSUER: bad })).toThrow(/WORKOS_ISSUER/);
  });

  it("fails with neither a client id nor an override, in production too", () => {
    expect(() => resolveWorkosIssuer(undefined, { NODE_ENV: "production" })).toThrow(
      /not configured/,
    );
  });

  it("accepts an override without a client id", () => {
    expect(resolveWorkosIssuer(undefined, { WORKOS_ISSUER: "https://auth.example.com" })).toBe(
      "https://auth.example.com",
    );
  });
});

describe("WorkOsJwtVerifier client_id check", { timeout: 15_000 }, () => {
  async function make() {
    const t = await createTestJwks();
    return {
      t,
      verifier: new WorkOsJwtVerifier({ jwks: t.jwks, issuer: t.issuer, clientId: "client_x" }),
    };
  }

  it("passes a numeric auth_time through as authTime and ignores any other type", async () => {
    const { t, verifier } = await make();
    await expect(
      verifier.verify(await t.sign({ sub: "u", client_id: "client_x", auth_time: 1_700_000_000 })),
    ).resolves.toEqual({ id: "u", email: undefined, authTime: 1_700_000_000 });
    const loose = await verifier.verify(
      await t.sign({ sub: "u", client_id: "client_x", auth_time: "1700000000" }),
    );
    expect(loose.authTime).toBeUndefined();
  });

  it("accepts a matching client_id", async () => {
    const { t, verifier } = await make();
    await expect(
      verifier.verify(await t.sign({ sub: "u", client_id: "client_x" })),
    ).resolves.toEqual({ id: "u", email: undefined });
  });

  it("rejects a different client_id", async () => {
    const { t, verifier } = await make();
    await expect(
      verifier.verify(await t.sign({ sub: "u", client_id: "client_other" })),
    ).rejects.toThrow("invalid token");
  });

  it("rejects a missing client_id", async () => {
    const { t, verifier } = await make();
    await expect(verifier.verify(await t.sign({ sub: "u" }))).rejects.toThrow("invalid token");
  });

  it("does not check client_id when none is configured", async () => {
    const t = await createTestJwks();
    const verifier = new WorkOsJwtVerifier({ jwks: t.jwks, issuer: t.issuer });
    await expect(verifier.verify(await t.sign({ sub: "u" }))).resolves.toBeDefined();
  });
});

describe("WorkOsJwtVerifier diagnostics", { timeout: 15_000 }, () => {
  it("warns with the failing claim name and never the token", async () => {
    const { t, verifier } = await setup();
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const token = await t.sign({ sub: "user_1" }, { issuer: "https://evil.example/" });
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
    const lines = warn.mock.calls.map((c) => String(c[0]));
    warn.mockRestore();
    expect(
      lines.some((l) => l.includes("claim=iss") && l.includes("ERR_JWT_CLAIM_VALIDATION_FAILED")),
    ).toBe(true);
    expect(lines.some((l) => l.includes(token) || l.includes("evil.example"))).toBe(false);
  });

  it("warns with the error class alone when the failure has no code or claim", async () => {
    const { t, verifier } = await setup();
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    await expect(verifier.verify(await t.sign({ sid: "s" }, { noSub: true }))).rejects.toThrow(
      "invalid token",
    );
    const lines = warn.mock.calls.map((c) => String(c[0]));
    warn.mockRestore();
    expect(lines).toEqual(["token verification failed: Error"]);
  });

  it("warns with the class, jose code and claim name in that order", async () => {
    const { t, verifier } = await setup();
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const token = await t.sign({ sub: "user_1" }, { issuer: "https://evil.example/" });
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
    const lines = warn.mock.calls.map((c) => String(c[0]));
    warn.mockRestore();
    expect(lines).toEqual([
      "token verification failed: JWTClaimValidationFailed ERR_JWT_CLAIM_VALIDATION_FAILED claim=iss",
    ]);
  });

  it("logs the expected issuer once at init", async () => {
    const t = await createTestJwks();
    const log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    new WorkOsJwtVerifier({ jwks: t.jwks, issuer: "https://a.example" });
    const lines = log.mock.calls.map((c) => String(c[0]));
    log.mockRestore();
    expect(lines.some((l) => l.includes("https://a.example"))).toBe(true);
  });
});

describe("WorkOsJwtVerifier claim shapes", { timeout: 15_000 }, () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it("accepts only RS256 by default, even from a key the JWKS trusts", async () => {
    // WorkOS signs access tokens with RS256. With that one algorithm pinned, a token signed
    // under another algorithm (RS512 here) is refused even though the JWKS serves its key.
    const { publicKey, privateKey } = await generateKeyPair("RS512");
    const issuer = "https://test.workos.example/user_management/client_test";
    const verifier = new WorkOsJwtVerifier({ jwks: async () => publicKey, issuer });
    const token = await new SignJWT({ sub: "user_1" })
      .setProtectedHeader({ alg: "RS512" })
      .setIssuer(issuer)
      .setExpirationTime("1h")
      .sign(privateKey);
    await expect(verifier.verify(token)).rejects.toThrow("invalid token");
  });

  it.each([
    ["an empty string", ""],
    ["a number", 12_345],
  ])("rejects a token whose sub is %s", async (_name, sub) => {
    // The user id must be a non-empty string: an empty or numeric sub names no WorkOS user.
    const { t, verifier } = await setup();
    await expect(verifier.verify(await t.sign({ sub }))).rejects.toThrow("invalid token");
  });

  it("ignores a client_id claim when no client id is configured", async () => {
    // The client_id check applies only when one is set; without it the claim is not compared.
    const { t, verifier } = await setup();
    await expect(
      verifier.verify(await t.sign({ sub: "user_1", client_id: "client_any" })),
    ).resolves.toMatchObject({ id: "user_1" });
  });

  it("drops an email claim that is not a string", async () => {
    // Only a string is an email; anything else is treated as no email at all.
    const { t, verifier } = await setup();
    const user = await verifier.verify(await t.sign({ sub: "user_1", email: 42 }));
    expect(user.email).toBeUndefined();
  });
});
