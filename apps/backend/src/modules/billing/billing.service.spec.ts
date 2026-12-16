import { randomBytes } from "node:crypto";
import type { EntitlementsResponse } from "@flump/api-contract";
import {
  ConflictException,
  GoneException,
  Logger,
  NotFoundException,
  ServiceUnavailableException,
} from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { BillingStripeClient, BillingTxDb } from "../../billing/stripe.client";
import { caught } from "../../testing/caught";
import { BillingService } from "./billing.service";

const randHex = () => randomBytes(6).toString("hex");

function configuredEnv() {
  return {
    STRIPE_SECRET_KEY: ["rk", "test", randHex()].join("_"),
    STRIPE_WEBHOOK_SECRET: ["whsec", randHex()].join("_"),
    STRIPE_PORTAL_CONFIG_ID: ["bpc", randHex()].join("_"),
    WEB_ORIGIN: "https://app.flump.uk",
  };
}

function makeStripeStub(overrides: Partial<BillingStripeClient> = {}): BillingStripeClient {
  return {
    createCustomer: vi.fn(async () => ({ id: ["cus", randHex()].join("_") })),
    findPriceByLookupKey: vi.fn(async (key) => ({ id: ["price", key, randHex()].join("_") })),
    createCheckoutSession: vi.fn(async () => ({
      id: ["cs", "test", randHex()].join("_"),
      url: "https://checkout.stripe.com/session/test",
    })),
    createPortalSession: vi.fn(async () => ({
      url: "https://billing.stripe.com/session/test",
    })),
    verifyWebhookEvent: vi.fn(),
    retrieveCheckoutSession: vi.fn(),
    retrieveSubscription: vi.fn(),
    retrieveInvoice: vi.fn(),
    retrieveCharge: vi.fn(),
    retrieveDispute: vi.fn(),
    retrieveEarlyFraudWarning: vi.fn(),
    listCustomerSubscriptions: vi.fn(async () => []),
    cancelSubscription: vi.fn(async () => undefined),
    deleteCustomer: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe("BillingService", () => {
  beforeEach(() => {
    const env = configuredEnv();
    vi.stubEnv("STRIPE_SECRET_KEY", env.STRIPE_SECRET_KEY);
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", env.STRIPE_WEBHOOK_SECRET);
    vi.stubEnv("STRIPE_PORTAL_CONFIG_ID", env.STRIPE_PORTAL_CONFIG_ID);
    vi.stubEnv("WEB_ORIGIN", env.WEB_ORIGIN);
  });

  afterEach(() => {
    vi.unstubAllEnvs();
  });

  it("answers 503 billing_unavailable when Stripe is not configured", async () => {
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const ds: BillingTxDb = { query: vi.fn(), transaction: vi.fn() };
    const plan = { getEntitlement: vi.fn() };
    const service = new BillingService(ds, plan, null);

    const checkoutErr = await caught(
      service.createCheckoutSession("user_1", "monthly"),
      ServiceUnavailableException,
    );
    expect(checkoutErr.getResponse()).toMatchObject({ code: "billing_unavailable" });

    const portalErr = await caught(
      service.createPortalSession("user_1"),
      ServiceUnavailableException,
    );
    expect(portalErr.getResponse()).toMatchObject({ code: "billing_unavailable" });
  });

  it("answers 409 already_plus when the caller already has active Plus", async () => {
    const ds: BillingTxDb = { query: vi.fn(), transaction: vi.fn() };
    const plan = {
      getEntitlement: vi.fn(async (): Promise<EntitlementsResponse> => ({
        plus: true,
        until: null,
        source: "stripe",
      })),
    };
    const stripe = makeStripeStub();
    const service = new BillingService(ds, plan, stripe);

    const err = await caught(service.createCheckoutSession("user_1", "annual"), ConflictException);
    expect(err.getResponse()).toEqual({
      code: "already_plus",
      message: "You already have Flump Plus.",
    });
    expect(stripe.createCustomer).not.toHaveBeenCalled();
  });

  it("creates a customer once, caches price lookup, and configures subscription vs lifetime checkout", async () => {
    const customerId = ["cus", randHex()].join("_");
    let storedCustomer: string | null = null;
    const query = vi.fn(async (sql: string, params: Array<unknown>) => {
      if (sql.startsWith("INSERT")) {
        storedCustomer ??= String(params[1]);
        return [];
      }
      return storedCustomer ? [{ stripe_customer_id: storedCustomer }] : [];
    });
    const ds: BillingTxDb = {
      query,
      transaction: async (cb) => cb({ query }),
    };
    const plan = {
      getEntitlement: vi.fn(async () => ({ plus: false, until: null, source: null })),
    };
    const stripe = makeStripeStub({
      createCustomer: vi.fn(async () => ({ id: customerId })),
    });
    const service = new BillingService(ds, plan, stripe);

    const monthly = await service.createCheckoutSession("user_1", "monthly");
    expect(monthly.url).toBe("https://checkout.stripe.com/session/test");
    expect(stripe.createCustomer).toHaveBeenCalledWith("user_1");
    expect(stripe.findPriceByLookupKey).toHaveBeenCalledWith("flump_plus_monthly");
    expect(stripe.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
        mode: "subscription",
        customerId,
        userId: "user_1",
        plan: "monthly",
        successUrl: "https://app.flump.uk/app/plus/return?session_id={CHECKOUT_SESSION_ID}",
        cancelUrl: "https://app.flump.uk/app/plus",
      }),
    );

    // Second monthly checkout reuses cached price and stored customer
    await service.createCheckoutSession("user_1", "monthly");
    expect(stripe.createCustomer).toHaveBeenCalledTimes(1);
    expect(stripe.findPriceByLookupKey).toHaveBeenCalledTimes(1);

    // Lifetime uses payment mode
    await service.createCheckoutSession("user_1", "lifetime");
    expect(stripe.findPriceByLookupKey).toHaveBeenCalledWith("flump_plus_lifetime");
    expect(stripe.createCheckoutSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ mode: "payment", plan: "lifetime" }),
    );
  });

  it("answers 404 no_billing_customer for portal without a customer, else passes configuration id", async () => {
    let storedCustomer: string | null = null;
    const ds: BillingTxDb = {
      query: vi.fn(async () => (storedCustomer ? [{ stripe_customer_id: storedCustomer }] : [])),
      transaction: vi.fn(),
    };
    const plan = { getEntitlement: vi.fn() };
    const stripe = makeStripeStub();
    const service = new BillingService(ds, plan, stripe);

    const missing = await caught(service.createPortalSession("user_1"), NotFoundException);
    expect(missing.getResponse()).toEqual({
      code: "no_billing_customer",
      message: "No billing account was found.",
    });

    storedCustomer = ["cus", randHex()].join("_");
    const portal = await service.createPortalSession("user_1");
    expect(portal.url).toBe("https://billing.stripe.com/session/test");
    expect(stripe.createPortalSession).toHaveBeenCalledWith({
      customerId: storedCustomer,
      configurationId: process.env.STRIPE_PORTAL_CONFIG_ID,
      returnUrl: "https://app.flump.uk/app/settings",
    });
  });

  it("enqueues created Stripe customer into stripe_customer_deletions when transaction fails (e.g. erasure fence 410) and kicks cleanup", async () => {
    const orphanId = ["cus", randHex()].join("_");
    const outerQuery = vi.fn(async () => []);
    const ds: BillingTxDb = {
      query: outerQuery,
      transaction: vi.fn(async () => {
        throw new GoneException({ code: "account_deleted", message: "Account erased." });
      }),
    };
    const plan = {
      getEntitlement: vi.fn(async () => ({ plus: false, until: null, source: null })),
    };
    const stripe = makeStripeStub({
      createCustomer: vi.fn(async () => ({ id: orphanId })),
    });
    const cleanup = { kick: vi.fn() };
    const service = new BillingService(ds, plan, stripe, cleanup);

    await caught(service.createCheckoutSession("user_1", "monthly"), GoneException);
    expect(stripe.deleteCustomer).not.toHaveBeenCalled();
    expect(outerQuery).toHaveBeenCalledWith(
      expect.stringContaining('INSERT INTO "stripe_customer_deletions"'),
      [orphanId],
    );
    expect(cleanup.kick).toHaveBeenCalledTimes(1);
  });

  it("rethrows the original transaction error even if enqueueing the orphan customer fails", async () => {
    const orphanId = ["cus", randHex()].join("_");
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const outerQuery = vi.fn(async (sql: string) => {
      if (sql.includes('INSERT INTO "stripe_customer_deletions"')) {
        throw new Error("outbox write failed");
      }
      return [];
    });
    const ds: BillingTxDb = {
      query: outerQuery,
      transaction: vi.fn(async () => {
        throw new GoneException({ code: "account_deleted", message: "Account erased." });
      }),
    };
    const plan = {
      getEntitlement: vi.fn(async () => ({ plus: false, until: null, source: null })),
    };
    const stripe = makeStripeStub({
      createCustomer: vi.fn(async () => ({ id: orphanId })),
    });
    const cleanup = { kick: vi.fn() };
    const service = new BillingService(ds, plan, stripe, cleanup);

    await caught(service.createCheckoutSession("user_1", "monthly"), GoneException);
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("outbox"));
    expect(cleanup.kick).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("enqueues duplicate Stripe customer inside the transaction when a concurrent insert wins", async () => {
    const winnerId = ["cus", randHex()].join("_");
    const loserId = ["cus", randHex()].join("_");
    const txQueries: Array<{ sql: string; params: Array<unknown> }> = [];
    const ds: BillingTxDb = {
      query: vi.fn(async () => []),
      transaction: async (cb) =>
        cb({
          query: vi.fn(async (sql: string, params: Array<unknown> = []) => {
            txQueries.push({ sql, params });
            if (sql.includes('SELECT "stripe_customer_id"')) {
              return [{ stripe_customer_id: winnerId }];
            }
            return [];
          }),
        }),
    };
    const plan = {
      getEntitlement: vi.fn(async () => ({ plus: false, until: null, source: null })),
    };
    const stripe = makeStripeStub({
      createCustomer: vi.fn(async () => ({ id: loserId })),
    });
    const cleanup = { kick: vi.fn() };
    const service = new BillingService(ds, plan, stripe, cleanup);

    await service.createCheckoutSession("user_1", "annual");
    expect(stripe.deleteCustomer).not.toHaveBeenCalled();
    expect(txQueries).toContainEqual({
      sql: expect.stringContaining('INSERT INTO "stripe_customer_deletions"'),
      params: [loserId],
    });
    expect(stripe.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: winnerId }),
    );
    expect(cleanup.kick).toHaveBeenCalledTimes(1);
  });

  it("delegates getEntitlements, rejects missing WEB_ORIGIN/portal config/null session URL, and expires price cache after 5 minutes", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-16T10:00:00.000Z"));
      const ds: BillingTxDb = {
        query: vi.fn(async () => [{ stripe_customer_id: "cus_1" }]),
        transaction: vi.fn(),
      };
      const expectedEntitlement: EntitlementsResponse = {
        plus: true,
        until: "2027-01-01T00:00:00.000Z",
        source: "stripe",
      };
      const plan = { getEntitlement: vi.fn(async () => expectedEntitlement) };
      const stripe = makeStripeStub();
      const service = new BillingService(ds, plan, stripe);

      expect(await service.getEntitlements("user_1")).toEqual(expectedEntitlement);

      // Missing WEB_ORIGIN in production -> 503 billing_unavailable on checkout and portal
      vi.stubEnv("NODE_ENV", "production");
      vi.stubEnv("WEB_ORIGIN", "");
      vi.mocked(plan.getEntitlement).mockResolvedValue({
        plus: false,
        until: null,
        source: null,
      });
      await caught(service.createCheckoutSession("user_1", "monthly"), ServiceUnavailableException);
      await caught(service.createPortalSession("user_1"), ServiceUnavailableException);
      vi.stubEnv("NODE_ENV", "test");

      // Missing portal config -> 503 billing_unavailable on portal
      vi.stubEnv("WEB_ORIGIN", "https://app.flump.uk");
      vi.stubEnv("STRIPE_PORTAL_CONFIG_ID", "");
      await caught(service.createPortalSession("user_1"), ServiceUnavailableException);
      vi.stubEnv("STRIPE_PORTAL_CONFIG_ID", "bpc_test");

      // Null checkout session URL -> 503 billing_unavailable
      vi.mocked(plan.getEntitlement).mockResolvedValue({
        plus: false,
        until: null,
        source: null,
      });
      vi.mocked(stripe.createCheckoutSession).mockResolvedValueOnce({ id: "cs_1", url: null });
      await caught(service.createCheckoutSession("user_1", "monthly"), ServiceUnavailableException);

      // Missing Stripe price for lookup key -> 503 billing_unavailable and logs error
      const errorSpy = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
      vi.mocked(stripe.findPriceByLookupKey).mockResolvedValueOnce(null);
      await caught(service.createCheckoutSession("user_1", "annual"), ServiceUnavailableException);
      expect(errorSpy).toHaveBeenCalledWith(expect.stringContaining("flump_plus_annual"));
      errorSpy.mockRestore();

      // Price cache hit within 5 min, then miss after 5 min (300_000 ms)
      const freshPlan = {
        getEntitlement: vi.fn(async () => ({ plus: false, until: null, source: null })),
      };
      const freshService = new BillingService(ds, freshPlan, stripe);
      await freshService.createCheckoutSession("user_1", "monthly");
      vi.mocked(stripe.findPriceByLookupKey).mockClear();
      await freshService.createCheckoutSession("user_1", "monthly");
      expect(stripe.findPriceByLookupKey).not.toHaveBeenCalled();

      vi.advanceTimersByTime(5 * 60 * 1000);
      await freshService.createCheckoutSession("user_1", "monthly");
      expect(stripe.findPriceByLookupKey).toHaveBeenCalledTimes(1);

      // clearPriceCache forces a fresh lookup even before TTL expires
      freshService.clearPriceCache();
      await freshService.createCheckoutSession("user_1", "monthly");
      expect(stripe.findPriceByLookupKey).toHaveBeenCalledTimes(2);
    } finally {
      vi.useRealTimers();
    }
  });
});
