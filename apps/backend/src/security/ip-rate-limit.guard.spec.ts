import { HttpException, HttpStatus, Logger } from "@nestjs/common";
import type { ExecutionContext } from "@nestjs/common";
import type { Reflector } from "@nestjs/core";
import { beforeAll, describe, expect, it, vi } from "vite-plus/test";
import { StripeWebhookController } from "../modules/billing/stripe-webhook.controller";
import { IpRateLimitGuard } from "./ip-rate-limit.guard";
import { IP_RATE_LIMIT, RATE_LIMIT_CLASS, RATE_LIMIT_POLICIES } from "./rate-limit.decorator";
import type { RateLimitStore } from "./rate-limit.store";

function make(allowed: boolean, metadataClass?: string) {
  const hit = vi.fn(() => ({ allowed, retryAfterSeconds: 30 }));
  const reflector: Pick<Reflector, "getAllAndOverride"> = {
    getAllAndOverride: vi.fn((key: unknown) =>
      key === RATE_LIMIT_CLASS ? metadataClass : undefined,
    ),
  };
  const store: Pick<RateLimitStore, "hit"> = { hit };
  const guard = new IpRateLimitGuard(reflector as Reflector, store as RateLimitStore);
  return { guard, hit };
}

function makeHttpCtx(
  req: {
    path?: string;
    url: string;
    method: string;
    headers: Record<string, string>;
    ip: string;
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

describe("IpRateLimitGuard", () => {
  beforeAll(() => {
    Logger.overrideLogger(false);
  });

  it("lets a non-HTTP context through without counting it against any address", () => {
    const { guard, hit } = make(false);
    const rpc = { getType: () => "rpc" } as ExecutionContext;
    // The limiter is for HTTP requests only: a queue or RPC context has no client address.
    expect(guard.canActivate(rpc)).toBe(true);
    expect(hit).not.toHaveBeenCalled();
  });

  it("answers 429 for an over-limit request even when no route was matched", () => {
    const { guard } = make(false);
    const setHeader = vi.fn();
    const http = makeHttpCtx(
      { path: "/accounts", url: "/accounts", method: "GET", headers: {}, ip: "203.0.113.9" },
      { setHeader },
    );
    let thrown: unknown;
    try {
      guard.canActivate(http);
    } catch (error) {
      thrown = error;
    }
    // A request with no route template (req.route unset) is still refused with 429 and the
    // store's 30-second Retry-After, not a 500 from reading a missing route.
    expect(thrown).toBeInstanceOf(HttpException);
    if (thrown instanceof HttpException) {
      expect(thrown.getStatus()).toBe(HttpStatus.TOO_MANY_REQUESTS);
    }
    expect(setHeader).toHaveBeenCalledWith("Retry-After", "30");
  });

  it("uses the dedicated stripeWebhook bucket and policy when annotated, leaving non-override classes on IP_RATE_LIMIT", () => {
    const req = {
      path: "/webhooks/stripe",
      url: "/webhooks/stripe",
      method: "POST",
      headers: {},
      ip: "54.187.205.235",
    };
    const http = makeHttpCtx(req, {
      handler: StripeWebhookController.prototype.handleStripeWebhook,
      cls: StripeWebhookController,
    });

    const stripe = make(true, "stripeWebhook");
    expect(stripe.guard.canActivate(http)).toBe(true);
    expect(stripe.hit).toHaveBeenCalledWith(
      expect.stringMatching(/^ip:.+:stripeWebhook$/),
      RATE_LIMIT_POLICIES.stripeWebhook,
    );

    const billing = make(true, "billing");
    expect(billing.guard.canActivate(http)).toBe(true);
    expect(billing.hit).toHaveBeenCalledWith(expect.stringMatching(/^ip:[^:]+$/), IP_RATE_LIMIT);

    // Over-limit request on stripeWebhook refuses with 429 and Retry-After
    const blocked = make(false, "stripeWebhook");
    const setHeader = vi.fn();
    const blockedHttp = makeHttpCtx(req, {
      handler: StripeWebhookController.prototype.handleStripeWebhook,
      cls: StripeWebhookController,
      setHeader,
    });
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
});
