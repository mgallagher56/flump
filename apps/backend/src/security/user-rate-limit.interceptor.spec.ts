import { HttpException, Logger, ServiceUnavailableException } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { lastValueFrom, of } from "rxjs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { RowShapeError } from "../common/parse-rows";
import { RATE_LIMIT_CLASS, RATE_LIMIT_SKIP } from "./rate-limit.decorator";
import type { RateLimitClass } from "./rate-limit.decorator";
import { MemorySharedRateLimitStore, RateLimitStore } from "./rate-limit.store";
import type { SharedRateLimitStore } from "./rate-limit.store";
import { signClientIp } from "./signed-client-ip";
import { UserRateLimitInterceptor } from "./user-rate-limit.interceptor";

const handler = () => undefined;

function context(cls: RateLimitClass | undefined, method = "POST") {
  const req = { method, path: "/x", route: { path: "/x" }, user: { id: "user-1" } };
  const res = { setHeader: vi.fn() };
  const ctx = {
    getType: () => "http",
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  };
  const reflector = new Reflector();
  vi.spyOn(reflector, "getAllAndOverride").mockImplementation((key) =>
    key === RATE_LIMIT_CLASS ? cls : undefined,
  );
  return { ctx: ctx as never, reflector };
}

const broken = (code?: string): SharedRateLimitStore => ({
  hit: () => Promise.reject(Object.assign(new Error("db down"), code ? { code } : {})),
  peek: () => Promise.reject(new Error("db down")),
  reset: () => Promise.reject(new Error("db down")),
  refund: () => Promise.reject(new Error("db down")),
});

/** A store whose row did not parse: PgRateLimitStore passes the RowShapeError on unchanged. */
const shapeMismatch = () => Promise.reject(new RowShapeError("rate-limit.hit", ["[0].count"]));
const unparsable: SharedRateLimitStore = {
  hit: shapeMismatch,
  peek: shapeMismatch,
  reset: shapeMismatch,
  refund: shapeMismatch,
};

const run = (interceptor: UserRateLimitInterceptor, ctx: never) =>
  lastValueFrom(interceptor.intercept(ctx, { handle: () => of("ok") }));

describe("UserRateLimitInterceptor shared buckets (M10)", () => {
  beforeEach(() => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  it("counts credential, mint and destructive in the shared store, reads and writes in memory", async () => {
    const shared = new MemorySharedRateLimitStore();
    const hit = vi.spyOn(shared, "hit");
    const memory = new RateLimitStore();
    for (const cls of ["credential", "tokenMint", "destructive"] as const) {
      const { ctx, reflector } = context(cls);
      await run(new UserRateLimitInterceptor(reflector, memory, shared), ctx);
    }
    const { ctx, reflector } = context(undefined, "GET");
    await run(new UserRateLimitInterceptor(reflector, memory, shared), ctx);
    expect(hit.mock.calls.map((c) => c[0])).toEqual([
      "user:user-1:credential",
      "user:user-1:tokenMint",
      "user:user-1:destructive",
    ]);
    expect(memory.size()).toBe(1);
  });

  it("answers 429 from the shared store once the limit is reached", async () => {
    const shared = new MemorySharedRateLimitStore();
    const { ctx, reflector } = context("tokenMint");
    const interceptor = new UserRateLimitInterceptor(reflector, new RateLimitStore(), shared);
    for (let i = 0; i < 5; i++) {
      await expect(run(interceptor, ctx)).resolves.toBe("ok");
    }
    const err = await run(interceptor, ctx).catch((error: unknown) => error);
    expect(err).toBeInstanceOf(HttpException);
    expect((err as HttpException).getStatus()).toBe(429);
  });

  it("logs a 429 with a keyed user reference, never the user id (S6)", async () => {
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const shared = new MemorySharedRateLimitStore();
    const { ctx, reflector } = context("tokenMint");
    const interceptor = new UserRateLimitInterceptor(reflector, new RateLimitStore(), shared);
    for (let i = 0; i < 5; i++) {
      await run(interceptor, ctx);
    }
    await run(interceptor, ctx).catch(() => undefined);
    const lines = warn.mock.calls.map((c) => String(c[0]));
    const line = lines.find((l) => l.startsWith("ratelimit_exceeded"));
    expect(line).toMatch(/userRef=[0-9a-f]{16}/);
    expect(lines.join("\n")).not.toContain("user-1");
  });

  it.each(["credential", "tokenMint", "destructive"] as const)(
    "fails closed for %s: a store error answers 503",
    async (cls) => {
      const { ctx, reflector } = context(cls);
      const interceptor = new UserRateLimitInterceptor(reflector, new RateLimitStore(), broken());
      await expect(run(interceptor, ctx)).rejects.toBeInstanceOf(ServiceUnavailableException);
    },
  );

  it.each(["bank", "bulkWrite", "dataExport"] as const)(
    "fails open for %s: a store error falls back to the in-memory counters",
    async (cls) => {
      const { ctx, reflector } = context(cls);
      const memory = new RateLimitStore();
      const interceptor = new UserRateLimitInterceptor(reflector, memory, broken());
      await expect(run(interceptor, ctx)).resolves.toBe("ok");
      expect(memory.size()).toBe(1);
    },
  );

  it.each(["bank", "bulkWrite", "dataExport"] as const)(
    "counts %s in the shared store, not in process memory",
    async (cls) => {
      const shared = new MemorySharedRateLimitStore();
      const hit = vi.spyOn(shared, "hit");
      const memory = new RateLimitStore();
      const { ctx, reflector } = context(cls);
      await run(new UserRateLimitInterceptor(reflector, memory, shared), ctx);
      expect(hit).toHaveBeenCalledTimes(1);
      expect(memory.size()).toBe(0);
    },
  );

  it.each(["credential", "tokenMint", "destructive"] as const)(
    "fails closed for %s when a row does not parse (RowShapeError): 503, as for a store error",
    async (cls) => {
      const { ctx, reflector } = context(cls);
      const memory = new RateLimitStore();
      const interceptor = new UserRateLimitInterceptor(reflector, memory, unparsable);
      await expect(run(interceptor, ctx)).rejects.toBeInstanceOf(ServiceUnavailableException);
      expect(memory.size()).toBe(0);
    },
  );

  it.each(["bank", "bulkWrite", "dataExport"] as const)(
    "fails open for %s when a row does not parse (RowShapeError): counted in memory instead",
    async (cls) => {
      const { ctx, reflector } = context(cls);
      const memory = new RateLimitStore();
      const interceptor = new UserRateLimitInterceptor(reflector, memory, unparsable);
      await expect(run(interceptor, ctx)).resolves.toBe("ok");
      expect(memory.size()).toBe(1);
    },
  );

  it("falls back to memory for every class when the table is missing (unmigrated dev schema)", async () => {
    const { ctx, reflector } = context("credential");
    const memory = new RateLimitStore();
    const interceptor = new UserRateLimitInterceptor(reflector, memory, broken("42P01"));
    await expect(run(interceptor, ctx)).resolves.toBe("ok");
    expect(memory.size()).toBe(2);
  });
});

/** A redeem request from `userId` at `ip`. */
function redeemContext(userId: string, ip: string, cls: RateLimitClass = "householdInviteAccept") {
  const req = { method: "POST", path: "/x", route: { path: "/x" }, user: { id: userId }, ip };
  const res = { setHeader: vi.fn() };
  const ctx = {
    getType: () => "http",
    getHandler: () => handler,
    getClass: () => class {},
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => res }),
  };
  const reflector = new Reflector();
  vi.spyOn(reflector, "getAllAndOverride").mockImplementation((key) =>
    key === RATE_LIMIT_CLASS ? cls : undefined,
  );
  return { ctx: ctx as never, reflector };
}

describe("UserRateLimitInterceptor businessInviteAccept", () => {
  afterEach(() => vi.restoreAllMocks());

  it("lets 60 tries an hour come from one address, and 5 from one person", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const shared = new MemorySharedRateLimitStore();
    const from = (person: string, ip: string) => {
      const { ctx, reflector } = redeemContext(person, ip, "businessInviteAccept");
      return run(new UserRateLimitInterceptor(reflector, new RateLimitStore(), shared), ctx).then(
        () => "ok",
        (error: unknown) => (error instanceof HttpException ? error.getStatus() : error),
      );
    };
    for (let n = 0; n < 60; n += 1) {
      await expect(from(`person-${Math.floor(n / 5)}`, "203.0.113.7")).resolves.toBe("ok");
    }
    await expect(from("next", "203.0.113.7")).resolves.toBe(429);
    await expect(from("person-0", "198.51.100.9")).resolves.toBe(429);
    await expect(from("next", "198.51.100.9")).resolves.toBe("ok");
  });
});

describe("UserRateLimitInterceptor householdInviteAccept (per user and per address)", () => {
  afterEach(() => vi.restoreAllMocks());

  it("counts both keys in the shared store and refuses the sixth try from one address", async () => {
    const shared = new MemorySharedRateLimitStore();
    const hit = vi.spyOn(shared, "hit");
    const memory = new RateLimitStore();
    // Five tries an hour: five different accounts from one address use the address up.
    for (let i = 1; i <= 5; i += 1) {
      const { ctx, reflector } = redeemContext(`user-${i}`, "203.0.113.7");
      await expect(run(new UserRateLimitInterceptor(reflector, memory, shared), ctx)).resolves.toBe(
        "ok",
      );
    }
    expect(hit.mock.calls.map((c) => c[0]).slice(0, 2)).toEqual([
      "user:user-1:householdInviteAccept",
      "ip:203.0.113.7:householdInviteAccept",
    ]);
    const { ctx, reflector } = redeemContext("user-6", "203.0.113.7");
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const err: unknown = await run(
      new UserRateLimitInterceptor(reflector, memory, shared),
      ctx,
    ).catch((error: unknown) => error);
    // The refusal is logged once, by route and a keyed user reference, never the user id.
    const lines = warn.mock.calls.map((call) => String(call[0]));
    expect(lines).toHaveLength(1);
    expect(lines[0]).toMatch(/^ratelimit_exceeded route=POST \/x userRef=\S+ retryAfter=\d+$/);
    expect(lines[0]).not.toContain("user-6");
    expect(err).toBeInstanceOf(HttpException);
    if (!(err instanceof HttpException)) {
      throw new Error("expected a HttpException");
    }
    expect(err.getStatus()).toBe(429);
    // Another address is unaffected.
    const other = redeemContext("user-6", "198.51.100.9");
    await expect(
      run(new UserRateLimitInterceptor(other.reflector, memory, shared), other.ctx),
    ).resolves.toBe("ok");
    // Nothing touched the in-memory store.
    expect(memory.size()).toBe(0);
  });

  it("holds a whole IPv6 /48 to ten times the limit, over any number of accounts and /64s", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const shared = new MemorySharedRateLimitStore();
    const from = (n: number, ip: string) => {
      const { ctx, reflector } = redeemContext(`user-${n}`, ip);
      return run(new UserRateLimitInterceptor(reflector, new RateLimitStore(), shared), ctx).then(
        () => "ok",
        (error: unknown) => (error instanceof HttpException ? error.getStatus() : error),
      );
    };
    // Five tries an hour for a /64, so 5 x 10 = 50 for its /48.
    for (let n = 1; n <= 50; n += 1) {
      await expect(from(n, `2001:db8:abcd:${n}::1`)).resolves.toBe("ok");
    }
    await expect(from(51, "2001:db8:abcd:99::1")).resolves.toBe(429);
    await expect(from(52, "2001:db8:abce:99::1")).resolves.toBe("ok");
  });

  it("does not count a refused address against the rest of its /48", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const shared = new MemorySharedRateLimitStore();
    const hit = vi.spyOn(shared, "hit");
    for (let n = 1; n <= 6; n += 1) {
      const { ctx, reflector } = redeemContext(`user-${n}`, "2001:db8:abcd:1::1");
      await run(new UserRateLimitInterceptor(reflector, new RateLimitStore(), shared), ctx).catch(
        () => undefined,
      );
    }
    const range = hit.mock.calls.filter(([key]) => key.includes("/48"));
    expect(range).toHaveLength(5);
  });

  it("refuses when the user's tries are spent even though the address still has some", async () => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    // The user bucket is full (retry in 20 minutes); the address bucket, counted second, is not.
    // The rule: a request is refused when either bucket is spent, so this is a 429 that carries
    // the user bucket's wait, 1,200 seconds.
    const shared: SharedRateLimitStore = {
      hit: (key) =>
        Promise.resolve(
          key.startsWith("user:")
            ? { allowed: false, retryAfterSeconds: 1200 }
            : { allowed: true, retryAfterSeconds: 0 },
        ),
      peek: () => Promise.reject(new Error("unused")),
      reset: () => Promise.reject(new Error("unused")),
      refund: () => Promise.reject(new Error("unused")),
    };
    const { ctx, reflector } = redeemContext("user-1", "203.0.113.7");
    const err = await run(
      new UserRateLimitInterceptor(reflector, new RateLimitStore(), shared),
      ctx,
    ).catch((error: unknown) => error);
    expect(err).toBeInstanceOf(HttpException);
    if (!(err instanceof HttpException)) {
      throw new Error("expected a HttpException");
    }
    expect(err.getStatus()).toBe(429);
    const res = (
      ctx as unknown as {
        switchToHttp(): { getResponse(): { setHeader: ReturnType<typeof vi.fn> } };
      }
    )
      .switchToHttp()
      .getResponse();
    expect(res.setHeader).toHaveBeenCalledWith("Retry-After", "1200");
  });

  it("keys the address bucket on the web server's signed client address when the key is set", async () => {
    // Built at runtime: a 40-character key, over the 32-character minimum.
    const key = "k".repeat(40);
    vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", key);
    try {
      const shared = new MemorySharedRateLimitStore();
      const hit = vi.spyOn(shared, "hit");
      // The socket address is the web server's; the signed header names the browser's address.
      const { ctx, reflector } = redeemContext("user-1", "10.0.0.1");
      const req = (ctx as unknown as { switchToHttp(): { getRequest(): Record<string, unknown> } })
        .switchToHttp()
        .getRequest();
      req.headers = {
        "x-flump-client-ip": "203.0.113.7",
        "x-flump-client-ip-sig": signClientIp(key, "203.0.113.7"),
      };
      await run(new UserRateLimitInterceptor(reflector, new RateLimitStore(), shared), ctx);
      expect(hit.mock.calls.map((c) => c[0])).toEqual([
        "user:user-1:householdInviteAccept",
        "ip:203.0.113.7:householdInviteAccept",
      ]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it("fails closed with 503 when the shared store is down", async () => {
    vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const { ctx, reflector } = redeemContext("user-1", "203.0.113.7");
    const err = await run(
      new UserRateLimitInterceptor(reflector, new RateLimitStore(), broken()),
      ctx,
    ).catch((error: unknown) => error);
    expect(err).toBeInstanceOf(ServiceUnavailableException);
  });
});

describe("UserRateLimitInterceptor: which requests are counted", () => {
  type Req = { method: string; path?: string; url?: string; user?: { id?: unknown } };

  function setUp(req: Req, opts: { type?: string; skip?: boolean } = {}) {
    const res = { setHeader: vi.fn() };
    const ctx = {
      getType: () => opts.type ?? "http",
      getHandler: () => handler,
      getClass: () => class {},
      switchToHttp: () => ({
        getRequest: () => ({ route: { path: "/x" }, ...req }),
        getResponse: () => res,
      }),
    };
    const reflector = new Reflector();
    vi.spyOn(reflector, "getAllAndOverride").mockImplementation((key) =>
      key === RATE_LIMIT_SKIP ? opts.skip : undefined,
    );
    const memory = new RateLimitStore();
    const shared = new MemorySharedRateLimitStore();
    const interceptor = new UserRateLimitInterceptor(reflector, memory, shared);
    return { ctx: ctx as never, interceptor, memory };
  }

  beforeEach(() => {
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });
  afterEach(() => vi.restoreAllMocks());

  const user = { id: "user-1" };

  it("leaves a context that is not HTTP alone", async () => {
    const { ctx, interceptor, memory } = setUp(
      { method: "POST", path: "/x", user },
      { type: "rpc" },
    );
    await expect(run(interceptor, ctx)).resolves.toBe("ok");
    expect(memory.size()).toBe(0);
  });

  it("leaves a handler marked to skip rate limiting alone", async () => {
    const { ctx, interceptor, memory } = setUp(
      { method: "POST", path: "/x", user },
      { skip: true },
    );
    await expect(run(interceptor, ctx)).resolves.toBe("ok");
    expect(memory.size()).toBe(0);
  });

  it("leaves /mcp alone, reading the URL when there is no path", async () => {
    const { ctx, interceptor, memory } = setUp({ method: "POST", url: "/mcp", user });
    await expect(run(interceptor, ctx)).resolves.toBe("ok");
    expect(memory.size()).toBe(0);
  });

  it("leaves requests with no user, or an empty user id, to the IP guard", async () => {
    for (const req of [
      { method: "POST", path: "/x" },
      { method: "POST", path: "/x", user: { id: "" } },
    ]) {
      const { ctx, interceptor, memory } = setUp(req);
      await expect(run(interceptor, ctx)).resolves.toBe("ok");
      expect(memory.size()).toBe(0);
    }
  });

  it.each(["GET", "HEAD", "OPTIONS"])(
    "counts %s against the read limit (600 a minute), not the write limit (120)",
    async (method) => {
      const { ctx, interceptor } = setUp({ method, path: "/x", user });
      // 121 requests: over the write limit of 120, well under the read limit of 600.
      for (let i = 0; i < 121; i++) {
        await expect(run(interceptor, ctx)).resolves.toBe("ok");
      }
    },
  );

  it("counts POST against the write limit of 120 a minute", async () => {
    const { ctx, interceptor } = setUp({ method: "POST", path: "/x", user });
    for (let i = 0; i < 120; i++) {
      await run(interceptor, ctx);
    }
    // An in-memory class refuses as the interceptor is called, before any observable exists.
    let err: unknown;
    try {
      run(interceptor, ctx);
    } catch (error) {
      err = error;
    }
    expect((err as HttpException).getStatus()).toBe(429);
  });
});
