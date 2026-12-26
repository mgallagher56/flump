import { HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import { Reflector } from "@nestjs/core";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { StripeWebhookController } from "../modules/billing/stripe-webhook.controller";
import { clientKey } from "./client-key";
import { IpRateLimitGuard } from "./ip-rate-limit.guard";
import {
  IP_RATE_LIMIT,
  RATE_LIMIT_CLASS,
  RATE_LIMIT_POLICIES,
  RATE_LIMIT_SKIP,
} from "./rate-limit.decorator";
import { RateLimitStore } from "./rate-limit.store";
import { CLIENT_IP_HEADER, CLIENT_IP_SIG_HEADER, signClientIp } from "./signed-client-ip";

function make(allowed: boolean, options: { metadataClass?: unknown; skip?: boolean } = {}) {
  const hit = vi.fn(() => ({ allowed, retryAfterSeconds: 30 }));
  const getAllAndOverride = vi.fn((key: unknown) => {
    if (key === RATE_LIMIT_SKIP) {
      return options.skip;
    }
    if (key === RATE_LIMIT_CLASS) {
      return options.metadataClass;
    }
    return;
  });
  const reflector: Pick<Reflector, "getAllAndOverride"> = { getAllAndOverride };
  const peek = vi.fn(() => ({ allowed: true, retryAfterSeconds: 0 }));
  const store: Pick<RateLimitStore, "hit" | "peek"> = { hit, peek };
  const guard = new IpRateLimitGuard(reflector as Reflector, store as RateLimitStore);
  return { guard, hit, peek, getAllAndOverride };
}

function makeHttpCtx(
  req: {
    path?: string;
    url: string;
    method: string;
    headers: Record<string, string>;
    ip: string;
    route?: { path?: string };
  },
  options: { handler?: unknown; cls?: unknown; setHeader?: ReturnType<typeof vi.fn> } = {},
): ExecutionContext {
  const setHeader = options.setHeader ?? vi.fn();
  return {
    getType: () => "http",
    getHandler: () => options.handler,
    getClass: () => options.cls,
    switchToHttp: () => ({ getRequest: () => req, getResponse: () => ({ setHeader }) }),
  } as ExecutionContext;
}

const createWarnSpy = () => vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

describe("IpRateLimitGuard", () => {
  let warnSpy: ReturnType<typeof createWarnSpy>;

  beforeEach(() => {
    warnSpy = createWarnSpy();
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("lets a non-HTTP context through without counting it against any address", () => {
    const { guard, hit } = make(false);
    const rpc = { getType: () => "rpc" } as ExecutionContext;
    // The limiter is for HTTP requests only: a queue or RPC context has no client address.
    expect(guard.canActivate(rpc)).toBe(true);
    expect(hit).not.toHaveBeenCalled();
  });

  it("answers 429 for an over-limit request and logs matched route template or unknown", () => {
    const { guard } = make(false);
    const setHeader = vi.fn();
    const unmatched = makeHttpCtx(
      { path: "/accounts", url: "/accounts", method: "GET", headers: {}, ip: "203.0.113.9" },
      { setHeader },
    );
    let thrown: unknown;
    try {
      guard.canActivate(unmatched);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(HttpException);
    if (thrown instanceof HttpException) {
      expect(thrown.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
    expect(setHeader).toHaveBeenCalledWith("Retry-After", "30");
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("route=GET unknown"));

    warnSpy.mockClear();
    const matched = makeHttpCtx({
      path: "/accounts",
      url: "/accounts",
      method: "GET",
      headers: {},
      ip: "203.0.113.9",
      route: { path: "/accounts" },
    });
    expect(() => guard.canActivate(matched)).toThrow(HttpException);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("route=GET /accounts"));
  });

  it("warns in production only when WEB_CLIENT_IP_HMAC_KEY is missing or short", () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", "");
    make(true);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("WEB_CLIENT_IP_HMAC_KEY"));

    warnSpy.mockClear();
    vi.stubEnv("NODE_ENV", "test");
    vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", "");
    make(true);
    expect(warnSpy).not.toHaveBeenCalled();

    warnSpy.mockClear();
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", "a".repeat(32));
    make(true);
    expect(warnSpy).not.toHaveBeenCalled();
  });

  it("uses signed client IP when valid, skips @SkipRateLimit(), and selects IP-override vs default policy", () => {
    const hmacKey = "k".repeat(32);
    vi.stubEnv("WEB_CLIENT_IP_HMAC_KEY", hmacKey);
    const signedIp = "198.51.100.42";
    const socketIp = "10.0.0.5";
    const req = {
      path: "/webhooks/stripe",
      url: "/webhooks/stripe",
      method: "POST",
      headers: {
        [CLIENT_IP_HEADER]: signedIp,
        [CLIENT_IP_SIG_HEADER]: signClientIp(hmacKey, signedIp),
      },
      ip: socketIp,
    };
    const handler = StripeWebhookController.prototype.handleStripeWebhook;
    const cls = StripeWebhookController;
    const http = makeHttpCtx(req, { handler, cls });

    // SkipRateLimit() bypasses store.hit
    const skipped = make(false, { skip: true });
    expect(skipped.guard.canActivate(http)).toBe(true);
    expect(skipped.getAllAndOverride).toHaveBeenCalledWith(RATE_LIMIT_SKIP, [handler, cls]);
    expect(skipped.hit).not.toHaveBeenCalled();

    // stripeWebhook override uses ip:<signedAddrKey>:stripeWebhook and RATE_LIMIT_POLICIES.stripeWebhook
    const stripe = make(true, { metadataClass: "stripeWebhook" });
    expect(stripe.guard.canActivate(http)).toBe(true);
    expect(stripe.getAllAndOverride).toHaveBeenCalledWith(RATE_LIMIT_CLASS, [handler, cls]);
    expect(stripe.hit).toHaveBeenCalledWith(
      `ip:${clientKey(signedIp)}:stripeWebhook`,
      RATE_LIMIT_POLICIES.stripeWebhook,
    );

    // Non-override class ("billing") and undefined/invalid metadata use default ip:<addrKey> + IP_RATE_LIMIT
    for (const metadataClass of ["billing", undefined, 123]) {
      const def = make(true, { metadataClass });
      expect(def.guard.canActivate(http)).toBe(true);
      expect(def.hit).toHaveBeenCalledWith(`ip:${clientKey(signedIp)}`, IP_RATE_LIMIT);
    }

    // Over-limit request on stripeWebhook refuses with 429 and Retry-After
    const blocked = make(false, { metadataClass: "stripeWebhook" });
    const setHeader = vi.fn();
    const blockedHttp = makeHttpCtx(req, { handler, cls, setHeader });
    let thrown: unknown;
    try {
      blocked.guard.canActivate(blockedHttp);
    } catch (error) {
      thrown = error;
    }
    expect(thrown).toBeInstanceOf(HttpException);
    if (thrown instanceof HttpException) {
      expect(thrown.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
    expect(setHeader).toHaveBeenCalledWith("Retry-After", "30");

    // Fallback to req.url when req.path is undefined and exempt /mcp path still skips
    const mcpHttp = makeHttpCtx({
      path: undefined,
      url: "/mcp",
      method: "POST",
      headers: {},
      ip: "127.0.0.1",
    });
    const mcpGuard = make(false);
    expect(mcpGuard.guard.canActivate(mcpHttp)).toBe(true);
    expect(mcpGuard.hit).not.toHaveBeenCalled();

    expect(
      Reflect.getMetadata(RATE_LIMIT_CLASS, StripeWebhookController.prototype.handleStripeWebhook),
    ).toBe("stripeWebhook");
  });

  it("counts an IPv6 caller against its /64, then its /48 at ten times the limit", () => {
    const { guard, hit } = make(true);
    const req = { path: "/x", url: "/x", method: "GET", headers: {}, ip: "2001:db8:abcd:12::1" };
    expect(guard.canActivate(makeHttpCtx(req))).toBe(true);
    // 300 a minute for the /64, so 300 x 10 = 3,000 for the /48.
    expect(hit.mock.calls).toEqual([
      ["ip:2001:db8:abcd:12::/64", IP_RATE_LIMIT],
      ["ip:2001:db8:abcd::/48", [{ limit: 3000, windowMs: 60_000 }]],
    ]);
  });

  it("refuses an IPv6 caller whose /48 is spent without counting it, and does not count one whose /64 is", () => {
    const { guard, hit, peek } = make(true);
    const req = { path: "/x", url: "/x", method: "GET", headers: {}, ip: "2001:db8:abcd:12::1" };
    peek.mockReturnValueOnce({ allowed: false, retryAfterSeconds: 30 });
    expect(() => guard.canActivate(makeHttpCtx(req))).toThrow(HttpException);
    expect(peek).toHaveBeenCalledWith("ip:2001:db8:abcd::/48", { limit: 3000, windowMs: 60_000 });
    expect(hit).not.toHaveBeenCalled();
    hit.mockReturnValueOnce({ allowed: false, retryAfterSeconds: 30 });
    expect(() => guard.canActivate(makeHttpCtx(req))).toThrow(HttpException);
    expect(hit).toHaveBeenCalledTimes(1);
  });
});

const handler = () => undefined;
class ProbeController {}

const real = (store: RateLimitStore) => {
  const guard = new IpRateLimitGuard(new Reflector(), store);
  return (ip: string): boolean => {
    const req = { path: "/x", url: "/x", method: "GET", headers: {}, ip };
    try {
      return guard.canActivate(makeHttpCtx(req, { handler, cls: ProbeController }));
    } catch {
      return false;
    }
  };
};
const servedOf = (count: number, serve: (n: number) => boolean) =>
  Array.from({ length: count }, (_, n) => serve(n)).filter(Boolean).length;
const ipv4 = (n: number) => `198.51.${100 + Math.floor(n / 250)}.${n % 250}`;

describe("IpRateLimitGuard with the real store", () => {
  beforeEach(() => {
    createWarnSpy();
    vi.useFakeTimers();
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it("serves new callers and signed-in people while one IPv6 /48 floods", () => {
    const store = new RateLimitStore();
    const serve = real(store);
    // The /48 holds 300 x 10 = 3,000 a minute, whatever the number of /64s.
    expect(servedOf(50_500, (n) => serve(`2001:db8:abcd:${n.toString(16)}::1`))).toBe(3000);
    // 3,000 /64 buckets and one /48 bucket: nothing is stored for a refused request.
    expect(store.size()).toBe(3001);
    expect(servedOf(1000, (n) => serve(ipv4(n)))).toBe(1000);
    expect(
      servedOf(1000, (n) => store.hit(`user:u${n}:read`, RATE_LIMIT_POLICIES.read).allowed),
    ).toBe(1000);
  });

  it("serves new callers and signed-in people while many IPv6 /48s flood, and still holds each /48", () => {
    const store = new RateLimitStore(200);
    const serve = real(store);
    const flood = (n: number) => serve(`2001:db8:${(n % 500).toString(16)}:${n.toString(16)}::1`);
    servedOf(5000, flood);
    // Two address pools of 200 each, and nothing for people yet.
    expect(store.size()).toBe(400);
    expect(servedOf(1000, (n) => serve(ipv4(n)))).toBe(1000);
    expect(
      servedOf(200, (n) => store.hit(`user:u${n}:read`, RATE_LIMIT_POLICIES.read).allowed),
    ).toBe(200);
    // The first /48 has had 5,000 / 500 = 10 requests, so 3,000 - 10 = 2,990 are left.
    expect(servedOf(4000, (n) => serve(`2001:db8:0:${(n + 6000).toString(16)}::1`))).toBe(2990);
  });
});
