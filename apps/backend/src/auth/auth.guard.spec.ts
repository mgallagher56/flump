import {
  ForbiddenException,
  GoneException,
  HttpException,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { AllowUninvited } from "./allow-uninvited";
import { AuthGuard as RealAuthGuard } from "./auth.guard";
import { DEV_BYPASS_TOKEN, DevBypassVerifier } from "./dev-bypass.verifier";
import { AllowErasedAccount } from "./erased-account";
import { AllowWithoutTerms, TERMS_ACCEPTANCE_CHECK } from "./terms-acceptance";
import type { TermsAcceptanceCheck } from "./terms-acceptance";
import { createTestJwks } from "./testing/test-jwks";
import type { TokenVerifier } from "./token-verifier";
import { WorkOsJwtVerifier } from "./workos-jwt.verifier";

type Req = {
  path?: string;
  headers?: Record<string, string | undefined>;
  user?: { id: string; email?: string };
};

const ctx = (request: Req): ExecutionContext =>
  ({ switchToHttp: () => ({ getRequest: () => request }) }) as unknown as ExecutionContext;

/** A terms check that says everyone has agreed, for the tests about the other checks. */
const agreedToTerms: TermsAcceptanceCheck = { hasAgreedToTermsInForce: async () => true };

/**
 * The guard with the terms check already agreed unless a test passes its own, so the tests below
 * about tokens, the beta and erasure are not refused by the terms check that runs after them.
 */
class AuthGuard extends RealAuthGuard {
  constructor(
    ...args: [
      ConstructorParameters<typeof RealAuthGuard>[0],
      ConstructorParameters<typeof RealAuthGuard>[1]?,
      ConstructorParameters<typeof RealAuthGuard>[2]?,
      ConstructorParameters<typeof RealAuthGuard>[3]?,
      ConstructorParameters<typeof RealAuthGuard>[4]?,
    ]
  ) {
    const [verifier, moduleRef, erased, membership, terms] = args;
    super(verifier, moduleRef, erased, membership, terms ?? agreedToTerms);
  }
}

// Sample ids are built at runtime, never written as literals (AGENTS.md section 15).
const ADMIN_ID = ["user", "admin"].join("_");
const OTHER_ID = ["user", "someone", "else"].join("_");

/** The error `promise` rejects with, narrowed to `type`; throws when it is anything else. */
const rejection = async <E extends Error>(
  promise: Promise<unknown>,
  type: abstract new (...args: Array<never>) => E,
): Promise<E> => {
  const err: unknown = await promise.catch((error: unknown) => error);
  if (!(err instanceof type)) {
    throw new Error(`expected a ${type.name}`);
  }
  return err;
};

const refusal = async (promise: Promise<unknown>) => {
  const err: unknown = await promise.catch((error: unknown) => error);
  if (!(err instanceof ForbiddenException)) {
    throw new Error("expected a ForbiddenException");
  }
  // The body is exactly what it was before invite links.
  expect(err.getResponse()).toEqual({
    statusCode: 403,
    error: "not_invited",
    message: "This account has not been invited to the Flump beta.",
  });
};

const withHandler = (handler: () => void): ExecutionContext =>
  new ExecutionContextHost([{ headers: { authorization: "Bearer x" } }], null, handler);

const verifierFor = (user: { id: string; email?: string }): TokenVerifier => ({
  verify: async () => user,
});

describe("AuthGuard", () => {
  let guard: AuthGuard;
  let validToken: string;

  beforeAll(async () => {
    Logger.overrideLogger(false);
    const t = await createTestJwks();
    guard = new AuthGuard(new WorkOsJwtVerifier({ jwks: t.jwks, issuer: t.issuer }));
    validToken = await t.sign({ sub: "user_123", email: "a@b.com" });
  });

  it("sets request.user from a valid token", async () => {
    const request: Req = { headers: { authorization: `Bearer ${validToken}` } };
    await expect(guard.canActivate(ctx(request))).resolves.toBe(true);
    expect(request.user?.id).toBe("user_123");
  });

  it("matches the scheme case-insensitively", async () => {
    const request: Req = { headers: { authorization: `bearer ${validToken}` } };
    await expect(guard.canActivate(ctx(request))).resolves.toBe(true);
    expect(request.user?.id).toBe("user_123");
  });

  it.each([
    ["no header", undefined],
    ["Basic scheme", "Basic x"],
    ["empty token", "Bearer "],
    ["whitespace-only token", "bearer   "],
    ["10 KB header", `Bearer ${"a".repeat(10 * 1024)}`],
    ["extra token parts", "Bearer a b"],
  ])("rejects %s", async (_name, header) => {
    const request: Req = { headers: { authorization: header } };
    await expect(guard.canActivate(ctx(request))).rejects.toBeInstanceOf(UnauthorizedException);
    expect(request.user).toBeUndefined();
  });

  it("rejects the mock token under the workos verifier", async () => {
    const request: Req = { headers: { authorization: `Bearer ${DEV_BYPASS_TOKEN}` } };
    await expect(guard.canActivate(ctx(request))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  it("maps a non-HTTP verifier error to UnauthorizedException", async () => {
    const verifier: TokenVerifier = {
      verify: async () => {
        throw new Error("boom internal detail");
      },
    };
    const request: Req = { headers: { authorization: "Bearer x" } };
    const err = await rejection(new AuthGuard(verifier).canActivate(ctx(request)), Error);
    expect(err).toBeInstanceOf(UnauthorizedException);
    expect(String(err.message)).not.toContain("boom");
  });

  it("leaves request.user undefined when the JWKS lookup fails", async () => {
    const failing = new WorkOsJwtVerifier({
      jwks: async () => {
        throw new Error("jwks down");
      },
      issuer: "https://x.example",
    });
    const request: Req = { headers: { authorization: `Bearer ${validToken}` } };
    await expect(new AuthGuard(failing).canActivate(ctx(request))).rejects.toBeInstanceOf(
      UnauthorizedException,
    );
    expect(request.user).toBeUndefined();
  });

  it("authenticates the dev token as dev_user_123 with the dev verifier", async () => {
    const request: Req = { headers: { authorization: `Bearer ${DEV_BYPASS_TOKEN}` } };
    await expect(new AuthGuard(new DevBypassVerifier()).canActivate(ctx(request))).resolves.toBe(
      true,
    );
    expect(request.user?.id).toBe("dev_user_123");
  });

  describe("header parsing with a verifier that accepts any token", () => {
    // A permissive verifier isolates the header rules: whatever reaches it would be accepted,
    // so a refusal here can only come from the guard's own parsing.
    const accepting: TokenVerifier = { verify: async (token) => ({ id: `user_${token}` }) };
    const run = (headers: Req["headers"] | undefined) =>
      new AuthGuard(accepting).canActivate(ctx({ headers }));

    it.each([
      ["a Basic scheme", "Basic abc"],
      ["a Token scheme", "Token abc"],
      ["three parts", "Bearer abc def"],
    ])("refuses %s before the token is checked", async (_name, header) => {
      await expect(run({ authorization: header })).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("refuses a request with no headers object as 401, not a crash", async () => {
      await expect(run(undefined)).rejects.toBeInstanceOf(UnauthorizedException);
    });

    it("accepts surrounding whitespace and several spaces after the scheme", async () => {
      // RFC 7235: credentials = auth-scheme 1*SP token68, so one or more spaces separate them;
      // the guard also trims the header. The token passed on is "abc" in both cases.
      const a: Req = { headers: { authorization: "  Bearer abc  " } };
      const b: Req = { headers: { authorization: "Bearer   abc" } };
      await expect(new AuthGuard(accepting).canActivate(ctx(a))).resolves.toBe(true);
      await expect(new AuthGuard(accepting).canActivate(ctx(b))).resolves.toBe(true);
      expect(a.user?.id).toBe("user_abc");
      expect(b.user?.id).toBe("user_abc");
    });

    it("gives the same message for a malformed header as for a bad token", async () => {
      // One generic message for every 401, so a caller cannot tell which check failed.
      const malformed = await rejection(run({ authorization: "Basic abc" }), Error);
      const rejecting: TokenVerifier = {
        verify: async () => {
          throw new Error("bad");
        },
      };
      const badToken = await rejection(
        new AuthGuard(rejecting).canActivate(ctx({ headers: { authorization: "Bearer abc" } })),
        Error,
      );
      expect(malformed.message).toBe("Authentication failed");
      expect(badToken.message).toBe("Authentication failed");
    });
  });

  it("no longer bypasses auth for /bank-connections/callback", async () => {
    const request: Req = { path: "/bank-connections/callback", headers: {} };
    await expect(guard.canActivate(ctx(request))).rejects.toBeInstanceOf(UnauthorizedException);
  });

  describe("closed beta allowlist", () => {
    const original = { ...process.env };
    afterEach(() => {
      process.env = { ...original };
    });
    /** A local run with no beta variables; each case sets what it needs. */
    const local = () => {
      process.env = { ...original, NODE_ENV: "test" };
      for (const name of [
        "BETA_ALLOWED_EMAILS",
        "BETA_ALLOWED_USER_IDS",
        "BETA_ADMIN_USER_IDS",
        "BETA_OPEN",
        "RAILWAY_ENVIRONMENT",
      ]) {
        delete process.env[name];
      }
    };

    const members = new Set<string>();
    const lookups: Array<string> = [];
    const membership = {
      isActiveMember: async (id: string) => {
        lookups.push(id);
        return members.has(id);
      },
    };
    const run = (user: { id: string; email?: string }, handler: () => void = () => {}) =>
      new AuthGuard(verifierFor(user), undefined, undefined, membership).canActivate(
        withHandler(handler),
      );

    it("does not restrict anyone on a local run with no allowlist and no admin", async () => {
      local();
      lookups.length = 0;
      await expect(run({ id: "anyone" })).resolves.toBe(true);
      expect(lookups).toEqual([]);
    });

    it("lets listed emails and ids in and refuses everyone else with not_invited", async () => {
      local();
      process.env.BETA_ALLOWED_EMAILS = "Owner@Example.com";
      process.env.BETA_ALLOWED_USER_IDS = "user_friend";
      await expect(run({ id: "u1", email: "owner@example.com" })).resolves.toBe(true);
      await expect(run({ id: "user_friend" })).resolves.toBe(true);
      await refusal(run({ id: "stranger", email: "x@y.com" }));
      await refusal(run({ id: "no-email" }));
    });

    it("an admin list alone makes the beta invite-only: admins and active members pass", async () => {
      local();
      process.env.BETA_ADMIN_USER_IDS = ADMIN_ID;
      members.clear();
      members.add("user_member");
      await expect(run({ id: "user_admin" })).resolves.toBe(true);
      await expect(run({ id: "user_member" })).resolves.toBe(true);
      await refusal(run({ id: "user_stranger" }));
      // Removal is read on the very next request (no cache).
      members.delete("user_member");
      await refusal(run({ id: "user_member" }));
    });

    it("a production-like process with no variables is invite-only (fail closed)", async () => {
      local();
      process.env.RAILWAY_ENVIRONMENT = "staging";
      members.clear();
      await refusal(run({ id: "anyone" }));
      process.env.BETA_OPEN = "true";
      await expect(run({ id: "anyone" })).resolves.toBe(true);
    });

    it("treats nobody as a member when the membership check cannot be resolved", async () => {
      local();
      process.env.BETA_ADMIN_USER_IDS = ADMIN_ID;
      const guard = new AuthGuard(verifierFor({ id: "user_member" }));
      await refusal(guard.canActivate(withHandler(() => {})));
    });

    it("lets an uninvited caller through only on a handler marked AllowUninvited", async () => {
      local();
      process.env.BETA_ADMIN_USER_IDS = ADMIN_ID;
      members.clear();
      class Probe {
        @AllowUninvited()
        redeem() {}
        other() {}
      }
      await expect(run({ id: "user_new" }, Probe.prototype.redeem)).resolves.toBe(true);
      await refusal(run({ id: "user_new" }, Probe.prototype.other));
    });

    it("refuses an uninvited caller when the context names no handler (no route marked AllowUninvited)", async () => {
      local();
      process.env.BETA_ADMIN_USER_IDS = ADMIN_ID;
      members.clear();
      // No handler means no AllowUninvited mark could have been read, so the beta check applies.
      const noHandler = {
        switchToHttp: () => ({ getRequest: () => ({ headers: { authorization: "Bearer x" } }) }),
      } as unknown as ExecutionContext;
      await refusal(
        new AuthGuard(
          verifierFor({ id: "user_new" }),
          undefined,
          undefined,
          membership,
        ).canActivate(noHandler),
      );
    });
  });
});

// The check is resolved lazily and once; an app without it (a lookup that throws) is
// treated as having no check, and the lookup is not repeated on every request.
const get = () => {
  throw new Error("not provided");
};

const request = (): Req => ({ headers: { authorization: `Bearer ${DEV_BYPASS_TOKEN}` } });

describe("AuthGuard erased-account check (BE-04)", () => {
  const erased = new Set(["dev_user_123"]);
  const check = { isErased: async (id: string) => erased.has(id) };
  const withHandler = (req: Req, handler: () => void): ExecutionContext =>
    new ExecutionContextHost([req], null, handler);

  it("refuses an erased account's valid token with 410 account_deleted (not 401)", async () => {
    const guard = new AuthGuard(new DevBypassVerifier(), undefined, check);
    const err: unknown = await guard
      .canActivate(withHandler(request(), () => {}))
      .catch((error: unknown) => error);
    expect(err).toBeInstanceOf(GoneException);
    expect(body(err)).toEqual({
      statusCode: 410,
      error: "account_deleted",
      message: "This account has been deleted.",
    });
  });

  it("lets the erased account through only on a handler marked AllowErasedAccount", async () => {
    const guard = new AuthGuard(new DevBypassVerifier(), undefined, check);
    class Probe {
      @AllowErasedAccount()
      retryDelete() {}
    }
    await expect(
      guard.canActivate(withHandler(request(), Probe.prototype.retryDelete)),
    ).resolves.toBe(true);
  });

  it("AllowUninvited does not exempt an erased account (it can never redeem an invite)", async () => {
    const guard = new AuthGuard(new DevBypassVerifier(), undefined, check);
    class Probe {
      @AllowUninvited()
      redeem() {}
    }
    await expect(guard.canActivate(withHandler(request(), Probe.prototype.redeem))).rejects.toThrow(
      GoneException,
    );
  });

  describe("while the beta is invite-only and the caller is not (or no longer) allowed", () => {
    // Erasure deletes an invited person's membership row, so a retried deletion arrives uninvited.
    let before: string | undefined;
    beforeEach(() => {
      before = process.env.BETA_ALLOWED_USER_IDS;
      process.env.BETA_ALLOWED_USER_IDS = OTHER_ID;
    });
    afterEach(() => {
      if (before === undefined) {
        delete process.env.BETA_ALLOWED_USER_IDS;
      } else {
        process.env.BETA_ALLOWED_USER_IDS = before;
      }
    });
    class Probe {
      @AllowErasedAccount()
      retryDelete() {}
      other() {}
    }

    it("still lets an erased account retry its deletion", async () => {
      const guard = new AuthGuard(new DevBypassVerifier(), undefined, check);
      await expect(
        guard.canActivate(withHandler(request(), Probe.prototype.retryDelete)),
      ).resolves.toBe(true);
    });

    it("answers 410 account_deleted elsewhere, not 403 not_invited", async () => {
      const guard = new AuthGuard(new DevBypassVerifier(), undefined, check);
      await expect(
        guard.canActivate(withHandler(request(), Probe.prototype.other)),
      ).rejects.toThrow(GoneException);
    });

    it("AllowErasedAccount alone does not exempt a caller who is neither erased nor invited", async () => {
      const guard = new AuthGuard(new DevBypassVerifier(), undefined, {
        isErased: async () => false,
      });
      const err: unknown = await guard
        .canActivate(withHandler(request(), Probe.prototype.retryDelete))
        .catch((error: unknown) => error);
      expect(body(err)).toMatchObject({ statusCode: 403, error: "not_invited" });
    });
  });

  it("passes accounts that are not erased, and resolves the check lazily from the app", async () => {
    erased.clear();
    const moduleRef = { get: () => check };
    const guard = new AuthGuard(new DevBypassVerifier(), moduleRef as never);
    await expect(guard.canActivate(withHandler(request(), () => {}))).resolves.toBe(true);
    erased.add("dev_user_123");
    await expect(guard.canActivate(withHandler(request(), () => {}))).rejects.toThrow(
      GoneException,
    );
  });

  it("still refuses an erased account when the context exposes no handler", async () => {
    // Without a handler there is no AllowErasedAccount mark to read, so the check must run.
    erased.add("dev_user_123");
    const guard = new AuthGuard(new DevBypassVerifier(), undefined, check);
    await expect(guard.canActivate(ctx(request()))).rejects.toThrow(GoneException);
  });

  it("lets requests through when the erased-account check cannot be found, looking once", async () => {
    const moduleRef = { get: vi.fn(get) };
    const guard = new AuthGuard(new DevBypassVerifier(), moduleRef as never);
    await expect(guard.canActivate(withHandler(request(), () => {}))).resolves.toBe(true);
    await expect(guard.canActivate(withHandler(request(), () => {}))).resolves.toBe(true);
    expect(moduleRef.get).toHaveBeenCalledTimes(1);
  });
});

function httpError(error: unknown): HttpException {
  if (!(error instanceof HttpException)) {
    throw new Error("expected an HttpException");
  }
  return error;
}

function body(error: unknown): unknown {
  return httpError(error).getResponse();
}

function status(error: unknown): number {
  return httpError(error).getStatus();
}

const termsCheck = (agreed: boolean) => {
  const hasAgreedToTermsInForce = vi.fn(async () => agreed);
  return { hasAgreedToTermsInForce };
};

const plain = () => {};

const on = (request: Req, handler: () => void): ExecutionContext =>
  new ExecutionContextHost([request], null, handler);

const signedIn = (): Req => ({ headers: { authorization: `Bearer ${DEV_BYPASS_TOKEN}` } });

describe("AuthGuard terms check (terms acceptance)", () => {
  it("refuses a caller who has not agreed with 403 terms_not_accepted", async () => {
    const check = termsCheck(false);
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      undefined,
      undefined,
      check,
    );
    const error = await guard.canActivate(on(signedIn(), plain)).catch((error: unknown) => error);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect(body(error)).toEqual({
      statusCode: 403,
      error: "terms_not_accepted",
      message: "Agree to the terms of use in Flump to carry on.",
    });
    expect(check.hasAgreedToTermsInForce).toHaveBeenCalledWith("dev_user_123");
  });

  it("lets a caller who has agreed through", async () => {
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      undefined,
      undefined,
      termsCheck(true),
    );
    await expect(guard.canActivate(on(signedIn(), plain))).resolves.toBe(true);
  });

  it("lets a caller who has not agreed through only on a handler marked AllowWithoutTerms", async () => {
    class Routes {
      @AllowWithoutTerms("test: reading the terms status")
      exempt() {}
    }
    const check = termsCheck(false);
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      undefined,
      undefined,
      check,
    );
    await expect(guard.canActivate(on(signedIn(), Routes.prototype.exempt))).resolves.toBe(true);
    expect(check.hasAgreedToTermsInForce).not.toHaveBeenCalled();
  });

  it("checks the terms when the context names no handler", async () => {
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      undefined,
      undefined,
      termsCheck(false),
    );
    const error = await guard.canActivate(ctx(signedIn())).catch((error: unknown) => error);
    expect(body(error)).toMatchObject({ error: "terms_not_accepted" });
  });

  it("fails closed with 503 when the read fails, never a pass", async () => {
    const guard = new RealAuthGuard(new DevBypassVerifier(), undefined, undefined, undefined, {
      hasAgreedToTermsInForce: async () => {
        throw new Error("connection refused");
      },
    });
    const error = await guard.canActivate(on(signedIn(), plain)).catch((error: unknown) => error);
    expect(status(error)).toBe(503);
    expect(body(error)).toEqual({
      code: "service_unavailable",
      message: "The service is busy. Please try again shortly.",
    });
  });

  it("fails closed with 503 when no terms check is provided, looking it up once", async () => {
    const moduleRef = {
      get: vi.fn((token: string) => {
        throw new Error(`${token} not provided`);
      }),
    };
    const guard = new RealAuthGuard(new DevBypassVerifier(), moduleRef as never);
    for (let i = 0; i < 2; i++) {
      const error = await guard.canActivate(on(signedIn(), plain)).catch((error: unknown) => error);
      expect(status(error)).toBe(503);
    }
    const termsLookups = moduleRef.get.mock.calls.filter(([t]) => t === TERMS_ACCEPTANCE_CHECK);
    expect(termsLookups).toHaveLength(1);
  });

  it("resolves the terms check lazily from the app", async () => {
    const check = termsCheck(true);
    const moduleRef = {
      get: vi.fn((token: string) => (token === TERMS_ACCEPTANCE_CHECK ? check : null)),
    };
    const guard = new RealAuthGuard(new DevBypassVerifier(), moduleRef as never);
    await expect(guard.canActivate(on(signedIn(), plain))).resolves.toBe(true);
    expect(check.hasAgreedToTermsInForce).toHaveBeenCalledTimes(1);
    // Looked up across the whole app, not only the auth module (the profile module provides it).
    expect(moduleRef.get).toHaveBeenCalledWith(TERMS_ACCEPTANCE_CHECK, { strict: false });
  });

  it("answers not_invited before asking an uninvited caller to agree", async () => {
    vi.stubEnv("BETA_ALLOWED_USER_IDS", ["user", "listed"].join("_"));
    try {
      const check = termsCheck(false);
      const guard = new RealAuthGuard(
        new DevBypassVerifier(),
        undefined,
        undefined,
        undefined,
        check,
      );
      const error = await guard.canActivate(on(signedIn(), plain)).catch((error: unknown) => error);
      expect(body(error)).toMatchObject({ error: "not_invited" });
      expect(check.hasAgreedToTermsInForce).not.toHaveBeenCalled();
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("answers 410 for an erased account before the terms", async () => {
    const check = termsCheck(false);
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      { isErased: async () => true },
      undefined,
      check,
    );
    const error = await guard.canActivate(on(signedIn(), plain)).catch((error: unknown) => error);
    expect(error).toBeInstanceOf(GoneException);
    expect(check.hasAgreedToTermsInForce).not.toHaveBeenCalled();
  });
});
