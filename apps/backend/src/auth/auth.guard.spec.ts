import {
  ForbiddenException,
  GoneException,
  HttpException,
  Logger,
  UnauthorizedException,
} from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { ExecutionContextHost } from "@nestjs/core/helpers/execution-context-host";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { caught } from "../testing/caught";
import { fakeAuthGate } from "../testing/fake-auth-gate";
import { AUTH_GATE } from "./auth-gate";
import type { AuthGate } from "./auth-gate";
import { AuthGuard as RealAuthGuard } from "./auth.guard";
import { DEV_BYPASS_TOKEN, DevBypassVerifier } from "./dev-bypass.verifier";
import { AllowErasedAccount } from "./erased-account";
import { AllowWithoutTerms } from "./terms-acceptance";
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

/** A guard with no gate injected, which resolves it lazily through this stand-in `ModuleRef.get`. */
const guardResolvingGate = (get: (token: unknown, options?: unknown) => AuthGate) =>
  new RealAuthGuard(new DevBypassVerifier(), { get } as never);

/**
 * The guard with a gate where nobody is erased and everyone has agreed to the terms,
 * unless a test passes its own, so the tests below about tokens are not refused by the gate.
 */
class AuthGuard extends RealAuthGuard {
  constructor(verifier: TokenVerifier, gate: AuthGate = fakeAuthGate()) {
    super(verifier, undefined, gate);
  }
}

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
      const missing = await rejection(run({}), Error);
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
      expect(missing.message).toBe("Authentication failed");
      expect(badToken.message).toBe("Authentication failed");
    });
  });

  it("no longer bypasses auth for /bank-connections/callback", async () => {
    const request: Req = { path: "/bank-connections/callback", headers: {} };
    await expect(guard.canActivate(ctx(request))).rejects.toBeInstanceOf(UnauthorizedException);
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

const plain = () => {};

const on = (request: Req, handler: () => void): ExecutionContext =>
  new ExecutionContextHost([request], null, handler);

const signedIn = (): Req => ({ headers: { authorization: `Bearer ${DEV_BYPASS_TOKEN}` } });

class Routes {
  @AllowErasedAccount()
  retryDelete() {}
  @AllowWithoutTerms("test: reading the terms status")
  termsStatus() {}
}

describe("AuthGuard erased-account check (BE-04)", () => {
  const ME = "dev_user_123";

  it("refuses an erased account's valid token with 410 account_deleted (not 401)", async () => {
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      fakeAuthGate({ erased: [ME] }),
    );
    const err = await caught(guard.canActivate(on(signedIn(), plain)), HttpException);
    expect(err).toBeInstanceOf(GoneException);
    expect(body(err)).toEqual({
      statusCode: 410,
      error: "account_deleted",
      message: "This account has been deleted.",
    });
  });

  it("lets the erased account through only on a handler marked AllowErasedAccount, whatever the terms say", async () => {
    // Not agreed: a retried deletion must still get through.
    const gate = fakeAuthGate({ erased: [ME], agreed: [] });
    const guard = new RealAuthGuard(new DevBypassVerifier(), undefined, gate);
    await expect(guard.canActivate(on(signedIn(), Routes.prototype.retryDelete))).resolves.toBe(
      true,
    );
    // Elsewhere 410 (finish the deletion), not 403 terms_not_accepted.
    expect(await caught(guard.canActivate(on(signedIn(), plain)), HttpException)).toBeInstanceOf(
      GoneException,
    );
  });

  it("asks about erasure on every request, even where the terms are skipped", async () => {
    const gate = fakeAuthGate();
    const guard = new RealAuthGuard(new DevBypassVerifier(), undefined, gate);
    await expect(guard.canActivate(on(signedIn(), Routes.prototype.termsStatus))).resolves.toBe(
      true,
    );
    expect(gate.asked).toEqual([{ userId: ME, ask: { erased: true, terms: false } }]);
  });

  it("reads the erasure afresh on every request, and resolves the gate lazily from the app", async () => {
    const gate = fakeAuthGate();
    const moduleRef = { get: vi.fn(() => gate) };
    const guard = guardResolvingGate(moduleRef.get);
    await expect(guard.canActivate(on(signedIn(), plain))).resolves.toBe(true);
    gate.erased.add(ME);
    expect(await caught(guard.canActivate(on(signedIn(), plain)), HttpException)).toBeInstanceOf(
      GoneException,
    );
    // Looked up once, across the whole app (ProfileModule provides it).
    expect(moduleRef.get).toHaveBeenCalledTimes(1);
    expect(moduleRef.get).toHaveBeenCalledWith(AUTH_GATE, { strict: false });
  });

  it("still refuses an erased account when the context exposes no handler", async () => {
    // Without a handler there is no AllowErasedAccount mark to read, so the check must run.
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      fakeAuthGate({ erased: [ME] }),
    );
    expect(await caught(guard.canActivate(ctx(signedIn())), HttpException)).toBeInstanceOf(
      GoneException,
    );
  });

  it("with no gate, answers 503 even on an exempt route", async () => {
    const guard = guardResolvingGate(() => {
      throw new Error("not provided");
    });
    for (const route of [Routes.prototype.termsStatus, plain]) {
      expect(status(await caught(guard.canActivate(on(signedIn(), route)), HttpException))).toBe(
        503,
      );
    }
  });

  it("retries resolving a missing gate on the next request, then keeps it", async () => {
    const gate = fakeAuthGate();
    const moduleRef = { get: vi.fn((): AuthGate => gate) };
    moduleRef.get.mockImplementationOnce(() => {
      throw new Error("not provided");
    });
    const guard = guardResolvingGate(moduleRef.get);
    expect(status(await caught(guard.canActivate(on(signedIn(), plain)), HttpException))).toBe(503);
    await expect(guard.canActivate(on(signedIn(), plain))).resolves.toBe(true);
    await expect(guard.canActivate(on(signedIn(), plain))).resolves.toBe(true);
    expect(moduleRef.get).toHaveBeenCalledTimes(2);
  });
});

describe("AuthGuard terms check (terms acceptance)", () => {
  it("refuses a caller who has not agreed with 403 terms_not_accepted", async () => {
    const gate = fakeAuthGate({ agreed: [] });
    const guard = new RealAuthGuard(new DevBypassVerifier(), undefined, gate);
    const error = await caught(guard.canActivate(on(signedIn(), plain)), HttpException);
    expect(error).toBeInstanceOf(ForbiddenException);
    expect(body(error)).toEqual({
      statusCode: 403,
      error: "terms_not_accepted",
      message: "Agree to the terms of use in Flump to carry on.",
    });
    expect(gate.asked).toEqual([{ userId: "dev_user_123", ask: { erased: true, terms: true } }]);
  });

  it("lets a caller who has agreed through", async () => {
    const guard = new RealAuthGuard(new DevBypassVerifier(), undefined, fakeAuthGate());
    await expect(guard.canActivate(on(signedIn(), plain))).resolves.toBe(true);
  });

  it("lets a caller who has not agreed through only on a handler marked AllowWithoutTerms, without asking", async () => {
    const gate = fakeAuthGate({ agreed: [] });
    const guard = new RealAuthGuard(new DevBypassVerifier(), undefined, gate);
    await expect(guard.canActivate(on(signedIn(), Routes.prototype.termsStatus))).resolves.toBe(
      true,
    );
    expect(gate.asked.map(({ ask }) => ask.terms)).toEqual([false]);
  });

  it("checks the terms when the context names no handler", async () => {
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      fakeAuthGate({ agreed: [] }),
    );
    const error = await caught(guard.canActivate(ctx(signedIn())), HttpException);
    expect(body(error)).toMatchObject({ error: "terms_not_accepted" });
  });

  it.each([
    ["a route that needs everything", plain],
    ["the terms status (erasure only)", Routes.prototype.termsStatus],
    ["the deletion retry", Routes.prototype.retryDelete],
  ])("fails closed with 503 when the gate read fails on %s, never a pass", async (_name, route) => {
    const guard = new RealAuthGuard(new DevBypassVerifier(), undefined, {
      answer: async () => {
        throw new Error("connection refused");
      },
    });
    const error = await caught(guard.canActivate(on(signedIn(), route)), HttpException);
    expect(status(error)).toBe(503);
    expect(body(error)).toEqual({
      code: "service_unavailable",
      message: "The service is busy. Please try again shortly.",
    });
  });

  it("fails closed with 503 when no gate is provided, looking it up on each request", async () => {
    const moduleRef = {
      get: vi.fn((token: unknown): AuthGate => {
        throw new Error(`${String(token)} not provided`);
      }),
    };
    const guard = guardResolvingGate(moduleRef.get);
    for (let i = 0; i < 2; i++) {
      expect(status(await caught(guard.canActivate(on(signedIn(), plain)), HttpException))).toBe(
        503,
      );
    }
    expect(moduleRef.get).toHaveBeenCalledTimes(2);
  });

  it("answers 410 for an erased account before the terms", async () => {
    const guard = new RealAuthGuard(
      new DevBypassVerifier(),
      undefined,
      fakeAuthGate({ erased: ["dev_user_123"], agreed: [] }),
    );
    expect(await caught(guard.canActivate(on(signedIn(), plain)), HttpException)).toBeInstanceOf(
      GoneException,
    );
  });
});
