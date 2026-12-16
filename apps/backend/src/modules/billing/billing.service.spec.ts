import { randomBytes } from "node:crypto";
import type { EntitlementsResponse } from "@flump/api-contract";
import { ConflictException, NotFoundException, ServiceUnavailableException } from "@nestjs/common";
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
        successUrl: "https://app.flump.uk/plus/return?session_id={CHECKOUT_SESSION_ID}",
        cancelUrl: "https://app.flump.uk/plus",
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
      returnUrl: "https://app.flump.uk/settings",
    });
  });
});
