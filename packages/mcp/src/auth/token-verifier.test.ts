import { afterEach, describe, expect, it, vi } from "vite-plus/test";
import {
  AuthenticationError,
  AuthorizationError,
  hashPatToken,
  PAT_ONLY_MESSAGE,
  TokenVerifier,
} from "./token-verifier.js";
import type { McpOAuthAdapter, McpTokenRecord, McpTokenStoreAdapter } from "./token-verifier.js";

/** Awaits a promise that must reject and returns its reason, checked to be a `type`. */
const rejectionAs = async <E>(
  promise: Promise<unknown>,
  type: abstract new (...args: Array<never>) => E,
): Promise<E> => {
  const reason = await promise.then(
    () => undefined,
    (error: unknown) => error,
  );
  if (!(reason instanceof type)) {
    throw new Error(`expected a rejection with ${type.name}`);
  }
  return reason;
};

const PAT = "flump_pat_0123456789abcdef0123456789abcdef";

function storeWith(record: Partial<McpTokenRecord> | null): McpTokenStoreAdapter {
  return {
    async findTokenByHash(hash) {
      if (!record || hash !== hashPatToken(PAT)) {
        return null;
      }
      return {
        id: "tok_1",
        userId: "user_abc",
        tokenHash: hash,
        scopes: ["mcp:read:anonymized"],
        anonymizeInstitutions: true,
        expiresAt: new Date(Date.now() + 86_400_000),
        revokedAt: null,
        ...record,
      };
    },
  };
}

/** A JWT-shaped string, built at runtime: the fake adapter below decides what it means. */
const jwtLike = (label: string) =>
  [{ alg: "RS256" }, { sub: label }, "sig"]
    .map((part) => Buffer.from(JSON.stringify(part)).toString("base64url"))
    .join(".");

const ACCEPTED_JWTS = new Set([jwtLike("good")]);

/** An OAuth adapter that accepts exactly `jwtLike("good")`, as connection conn_1 of user_oauth. */
function oauthWith(
  allowProposals = false,
  overrides: Partial<McpOAuthAdapter> = {},
): McpOAuthAdapter {
  return {
    resource: "https://mcp.example.test/mcp",
    issuer: "https://auth.example.test",
    async identifyAccessToken(token) {
      if (!ACCEPTED_JWTS.has(token)) {
        throw new AuthenticationError("bad token");
      }
      return {
        limitKey: "sign_in_1",
        resolve: async () => ({ userId: "user_oauth", connectionId: "conn_1", allowProposals }),
      };
    },
    ...overrides,
  };
}

describe("TokenVerifier (PAT-only)", () => {
  it("rejects the mock tokens by default", async () => {
    const verifier = new TokenVerifier();
    for (const token of ["mock-session-token", "mock_mcp_x"]) {
      await expect(verifier.verifyAuthorizationHeader(`Bearer ${token}`)).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    }
  });

  it("accepts only the exact configured dev token and returns the dev identity", async () => {
    const verifier = new TokenVerifier({ devToken: "dev-secret", devUserId: "dev_1" });
    await expect(verifier.verifyAuthorizationHeader("Bearer dev-secret")).resolves.toEqual({
      userId: "dev_1",
      scopes: ["mcp:read:anonymized"],
      anonymizeInstitutions: true,
      type: "dev",
    });
    await expect(verifier.verifyAuthorizationHeader("Bearer other")).rejects.toBeInstanceOf(
      AuthenticationError,
    );
    await expect(verifier.verifyAuthorizationHeader("Bearer mock_mcp_x")).rejects.toBeInstanceOf(
      AuthenticationError,
    );
  });

  it("defaults the dev user id", async () => {
    const verifier = new TokenVerifier({ devToken: "dev-secret" });
    const verified = await verifier.verifyAuthorizationHeader("Bearer dev-secret");
    expect(verified.userId).toBe("dev_user");
  });

  it("rejects an unsigned JWT-shaped token", async () => {
    const payload = Buffer.from(JSON.stringify({ sub: "attacker" })).toString("base64");
    const verifier = new TokenVerifier();
    const err = await rejectionAs(
      verifier.verifyAuthorizationHeader(`Bearer eyJhbGciOiJub25lIn0.${payload}.sig`),
      AuthenticationError,
    );
    expect(err).toBeInstanceOf(AuthenticationError);
    expect(err.message).toBe(
      "This token is not accepted. Connect with Flump sign-in, or use a token created in Flump under AI connections.",
    );
  });

  it("rejects missing, malformed and empty headers", async () => {
    const verifier = new TokenVerifier();
    for (const header of [undefined, "Basic abc", "Bearer ", "Bearer    "]) {
      await expect(verifier.verifyAuthorizationHeader(header)).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    }
  });

  it("resolves a valid PAT", async () => {
    const verifier = new TokenVerifier({ tokenStore: storeWith({}) });
    await expect(verifier.verifyAuthorizationHeader(`Bearer ${PAT}`)).resolves.toMatchObject({
      userId: "user_abc",
      tokenId: "tok_1",
      type: "pat",
    });
  });

  it("hashes a whitespace-padded PAT the same", async () => {
    const verifier = new TokenVerifier({ tokenStore: storeWith({}) });
    await expect(verifier.verifyAuthorizationHeader(`Bearer   ${PAT}  `)).resolves.toMatchObject({
      userId: "user_abc",
    });
  });

  it("rejects a PAT whose row has no expiry or an unreadable one (S2)", async () => {
    for (const expiresAt of [null, new Date(Number.NaN)]) {
      const verifier = new TokenVerifier({ tokenStore: storeWith({ expiresAt }) });
      const err = await rejectionAs(
        verifier.verifyAuthorizationHeader(`Bearer ${PAT}`),
        AuthenticationError,
      );
      expect(err).toBeInstanceOf(AuthenticationError);
      expect(err.message).toContain("no expiry");
    }
  });

  it("rejects revoked, expired and unknown PATs", async () => {
    const cases: Array<Partial<McpTokenRecord> | null> = [
      { revokedAt: new Date() },
      { expiresAt: new Date(Date.now() - 1000) },
      null,
    ];
    for (const record of cases) {
      const verifier = new TokenVerifier({ tokenStore: storeWith(record) });
      const err = await rejectionAs(
        verifier.verifyAuthorizationHeader(`Bearer ${PAT}`),
        AuthenticationError,
      );
      expect(err).toBeInstanceOf(AuthenticationError);
      expect(err.message).not.toContain(PAT);
    }
  });

  it("rejects a PAT when no token store is configured", async () => {
    const verifier = new TokenVerifier();
    await expect(verifier.verifyAuthorizationHeader(`Bearer ${PAT}`)).rejects.toBeInstanceOf(
      AuthenticationError,
    );
  });

  it("takes a tab after the scheme, and refuses any other character there", async () => {
    const dev = new TokenVerifier({ devToken: "dev-secret" });
    await expect(dev.verifyAuthorizationHeader("Bearer\tdev-secret")).resolves.toMatchObject({
      type: "dev",
    });
    // "Basic" and two spaces is as long as "Bearer" and one, so what follows is the token itself.
    for (const header of ["Bearer:dev-secret", "Bearer_dev-secret", "Basic  dev-secret"]) {
      await expect(dev.verifyAuthorizationHeader(header)).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    }
  });

  it("treats the Bearer scheme case-insensitively", async () => {
    const verifier = new TokenVerifier({ devToken: "dev-secret" });
    for (const scheme of ["bearer", "BEARER", "BeArEr"]) {
      await expect(
        verifier.verifyAuthorizationHeader(`${scheme} dev-secret`),
      ).resolves.toMatchObject({ type: "dev" });
    }
  });
});

const reasonFor = async (verifier: TokenVerifier, header?: string) =>
  (await rejectionAs(verifier.verifyAuthorizationHeader(header), Error)).message;

describe("TokenVerifier details", () => {
  it("throws errors named AuthenticationError, the name the transport logs", async () => {
    const err = await rejectionAs(
      new TokenVerifier().verifyAuthorizationHeader(undefined),
      AuthenticationError,
    );
    expect(err.name).toBe("AuthenticationError");
  });

  it("says why a token was refused", async () => {
    expect(await reasonFor(new TokenVerifier(), undefined)).toMatch(/Authorization header/);
    expect(await reasonFor(new TokenVerifier(), "Bearer    ")).toMatch(/empty/i);
    expect(
      await reasonFor(
        new TokenVerifier({ tokenStore: storeWith({ revokedAt: new Date() }) }),
        `Bearer ${PAT}`,
      ),
    ).toMatch(/revoked/);
    expect(
      await reasonFor(
        new TokenVerifier({ tokenStore: storeWith({ expiresAt: new Date(Date.now() - 60_000) }) }),
        `Bearer ${PAT}`,
      ),
    ).toMatch(/expired/);
    expect(
      await reasonFor(new TokenVerifier({ tokenStore: storeWith(null) }), `Bearer ${PAT}`),
    ).toMatch(/not recognised/);
    expect(await reasonFor(new TokenVerifier(), `Bearer ${PAT}`)).toMatch(/not recognised/);
  });

  it("rejects a header that does not start with the scheme, or that runs onto a second line", async () => {
    const verifier = new TokenVerifier({ devToken: "dev-secret" });
    for (const header of ["xBearer dev-secret", "Bearer dev-secret\nX-Other: 1"]) {
      await expect(verifier.verifyAuthorizationHeader(header)).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    }
  });

  it("ignores whitespace around the token, so a padded dev token still matches exactly", async () => {
    const verifier = new TokenVerifier({ devToken: "dev-secret" });
    await expect(verifier.verifyAuthorizationHeader("Bearer dev-secret  ")).resolves.toMatchObject({
      type: "dev",
    });
  });

  it("gives a row with no stored scopes the default anonymised read scope", async () => {
    const verifier = new TokenVerifier({
      tokenStore: storeWith({ scopes: null as unknown as Array<string> }),
    });
    const verified = await verifier.verifyAuthorizationHeader(`Bearer ${PAT}`);
    expect(verified.scopes).toEqual(["mcp:read:anonymized"]);
    expect(verified.anonymizeInstitutions).toBe(true);
  });

  it("hashes with SHA-256 over the trimmed token", () => {
    // FIPS 180-2 test vector: SHA-256("abc").
    const abc = "ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad";
    expect(hashPatToken("abc")).toBe(abc);
    expect(hashPatToken("  abc\t")).toBe(abc);
  });

  it("publishes no protected resource metadata while OAuth is off", () => {
    expect(new TokenVerifier().getOAuthProtectedResourceMetadata()).toBeNull();
  });

  it("publishes the OAuth resource, issuer and scopes while OAuth is on", () => {
    const meta = new TokenVerifier({ oauth: oauthWith() }).getOAuthProtectedResourceMetadata();
    expect(meta).toEqual({
      resource: "https://mcp.example.test/mcp",
      authorization_servers: ["https://auth.example.test"],
      bearer_methods_supported: ["header"],
      scopes_supported: ["offline_access"],
    });
  });

  it("records a request through the store when it can, and is a no-op when it cannot", async () => {
    const recordRequest = vi.fn().mockResolvedValue(undefined);
    await new TokenVerifier({
      tokenStore: { ...storeWith({}), recordRequest },
    }).recordRequest("tok_1", 2);
    expect(recordRequest).toHaveBeenCalledWith("tok_1", 2);
    await expect(
      new TokenVerifier({ tokenStore: storeWith({}) }).recordRequest("tok_1", 1),
    ).resolves.toBeUndefined();
    await expect(new TokenVerifier().recordRequest("tok_1", 1)).resolves.toBeUndefined();
  });
});

describe("TokenVerifier at the expiry instant", () => {
  // A token is valid only while the time is before its expiry (as for a JWT's `exp`, RFC 7519
  // section 4.1.4): refused at the exact millisecond of expiry, accepted one millisecond before.
  const expiry = new Date("2026-11-19T12:00:00.000Z");
  const verify = () =>
    new TokenVerifier({ tokenStore: storeWith({ expiresAt: expiry }) }).verifyAuthorizationHeader(
      `Bearer ${PAT}`,
    );

  afterEach(() => vi.useRealTimers());

  it("refuses a token at its exact expiry instant", async () => {
    vi.useFakeTimers({ now: expiry.getTime() });
    const err = await rejectionAs(verify(), AuthenticationError);
    expect(err).toBeInstanceOf(AuthenticationError);
    expect(err.message).toMatch(/expired/);
  });

  it("accepts a token one millisecond before it expires", async () => {
    vi.useFakeTimers({ now: expiry.getTime() - 1 });
    await expect(verify()).resolves.toMatchObject({ userId: "user_abc", tokenId: "tok_1" });
  });
});

describe("TokenVerifier with OAuth", () => {
  it("accepts a token the adapter verifies, as a read-only oauth caller with its connection", async () => {
    const verifier = new TokenVerifier({ oauth: oauthWith() });
    await expect(verifier.verifyAuthorizationHeader(`Bearer ${jwtLike("good")}`)).resolves.toEqual({
      userId: "user_oauth",
      connectionId: "conn_1",
      scopes: ["mcp:read:anonymized"],
      anonymizeInstitutions: true,
      type: "oauth",
    });
  });

  it("names whose limit each kind of credential counts against, before resolving it", async () => {
    const resolve = vi.fn();
    const verifier = new TokenVerifier({
      tokenStore: storeWith({}),
      devToken: "dev-secret",
      oauth: oauthWith(false, {
        identifyAccessToken: async () => ({ limitKey: "sign_in_1", resolve }),
      }),
    });
    const keyFor = async (token: string) =>
      (await verifier.identifyAuthorizationHeader(`Bearer ${token}`)).limitKey;
    expect(await keyFor(PAT)).toBe("tok:tok_1");
    expect(await keyFor("dev-secret")).toBe("usr:dev_user");
    expect(await keyFor(jwtLike("good"))).toBe("conn:sign_in_1");
    expect(resolve).not.toHaveBeenCalled();
  });

  it("adds write:stage only when the person let the connection propose changes", async () => {
    const verifier = new TokenVerifier({ oauth: oauthWith(true) });
    const verified = await verifier.verifyAuthorizationHeader(`Bearer ${jwtLike("good")}`);
    expect(verified.scopes).toEqual(["mcp:read:anonymized", "write:stage"]);
  });

  it("refuses a JWT on a route for personal access tokens without asking the adapter", async () => {
    const identifyAccessToken = vi.fn();
    const verifier = new TokenVerifier({ oauth: oauthWith(false, { identifyAccessToken }) });
    const err = await rejectionAs(
      verifier.verifyAuthorizationHeader(`Bearer ${jwtLike("good")}`, { patOnly: true }),
      AuthenticationError,
    );
    expect(err.message).toBe(PAT_ONLY_MESSAGE);
    expect(identifyAccessToken).not.toHaveBeenCalled();
    // The same token is accepted where OAuth is allowed.
    const open = new TokenVerifier({ oauth: oauthWith() });
    await expect(
      open.verifyAuthorizationHeader(`Bearer ${jwtLike("good")}`, { patOnly: false }),
    ).resolves.toMatchObject({ type: "oauth" });
  });

  it("still accepts a personal access token on a route for personal access tokens", async () => {
    const verifier = new TokenVerifier({ tokenStore: storeWith({}), oauth: oauthWith() });
    await expect(
      verifier.verifyAuthorizationHeader(`Bearer ${PAT}`, { patOnly: true }),
    ).resolves.toMatchObject({ type: "pat", tokenId: "tok_1" });
  });

  it("passes the adapter's refusals through unchanged", async () => {
    const verifier = new TokenVerifier({ oauth: oauthWith() });
    const err = await rejectionAs(
      verifier.verifyAuthorizationHeader(`Bearer ${jwtLike("bad")}`),
      AuthenticationError,
    );
    expect(err.message).toBe("bad token");
    const refusing = new TokenVerifier({
      oauth: oauthWith(false, {
        identifyAccessToken: async () => ({
          limitKey: "sign_in_1",
          resolve: async () => {
            throw new AuthorizationError("ai_data_access_required", "Share a data set first.");
          },
        }),
      }),
    });
    const denied = await rejectionAs(
      refusing.verifyAuthorizationHeader(`Bearer ${jwtLike("good")}`),
      AuthorizationError,
    );
    expect(denied.code).toBe("ai_data_access_required");
  });

  it("never hands a PAT or a non-JWT string to the OAuth adapter", async () => {
    const identifyAccessToken = vi.fn();
    const verifier = new TokenVerifier({ oauth: oauthWith(false, { identifyAccessToken }) });
    for (const token of [PAT, "not-a-jwt", "a.b", "a.b.c.d"]) {
      await expect(verifier.verifyAuthorizationHeader(`Bearer ${token}`)).rejects.toBeInstanceOf(
        AuthenticationError,
      );
    }
    expect(identifyAccessToken).not.toHaveBeenCalled();
  });

  it("refuses an unsigned (alg none, empty signature) token before the adapter", async () => {
    const identifyAccessToken = vi.fn();
    const verifier = new TokenVerifier({ oauth: oauthWith(false, { identifyAccessToken }) });
    const unsigned = `${jwtLike("good").split(".").slice(0, 2).join(".")}.`;
    await expect(verifier.verifyAuthorizationHeader(`Bearer ${unsigned}`)).rejects.toBeInstanceOf(
      AuthenticationError,
    );
    expect(identifyAccessToken).not.toHaveBeenCalled();
  });

  it("records connection usage through the adapter, and is a no-op without OAuth", async () => {
    const recordRequest = vi.fn().mockResolvedValue(undefined);
    await new TokenVerifier({ oauth: oauthWith(false, { recordRequest }) }).recordConnectionRequest(
      "conn_1",
      3,
    );
    expect(recordRequest).toHaveBeenCalledWith("conn_1", 3);
    await expect(new TokenVerifier().recordConnectionRequest("conn_1", 1)).resolves.toBeUndefined();
  });

  it("marks only genuine credentials as not a guess", () => {
    expect(new AuthenticationError("x").genuine).toBe(false);
    expect(new AuthenticationError("x", { genuine: true }).genuine).toBe(true);
  });
});
