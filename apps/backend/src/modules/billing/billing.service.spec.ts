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
    createPlanChangeSession: vi.fn(async () => ({
      url: "https://billing.stripe.com/session/change",
    })),
    verifyWebhookEvent: vi.fn(),
    retrieveCheckoutSession: vi.fn(),
    retrieveSubscription: vi.fn(),
    findRenewal: vi.fn(),
    retrieveInvoice: vi.fn(),
    retrieveCharge: vi.fn(),
    retrieveDispute: vi.fn(),
    findPaymentIntentInvoiceId: vi.fn(async () => null),
    retrieveEarlyFraudWarning: vi.fn(),
    listCustomerSubscriptions: vi.fn(async () => []),
    expireOpenCheckoutSessions: vi.fn(async () => undefined),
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

  it("answers 503 billing_unavailable when Stripe client is null or env is not configured", async () => {
    const ds: BillingTxDb = { query: vi.fn(), transaction: vi.fn() };
    const plan = { isForTwoOpenFor: vi.fn(async () => false), getEntitlement: vi.fn() };

    // 1. Env configured, Stripe client null
    const nullClientService = new BillingService(ds, plan, null);
    const nullCheckoutErr = await caught(
      nullClientService.createCheckoutSession("user_1", "monthly"),
      ServiceUnavailableException,
    );
    expect(nullCheckoutErr.getResponse()).toMatchObject({ code: "billing_unavailable" });
    const nullPortalErr = await caught(
      nullClientService.createPortalSession("user_1"),
      ServiceUnavailableException,
    );
    expect(nullPortalErr.getResponse()).toMatchObject({ code: "billing_unavailable" });

    // 2. Stripe client present, STRIPE_SECRET_KEY empty
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    const unconfiguredService = new BillingService(ds, plan, makeStripeStub());
    const unconfCheckoutErr = await caught(
      unconfiguredService.createCheckoutSession("user_1", "monthly"),
      ServiceUnavailableException,
    );
    expect(unconfCheckoutErr.getResponse()).toMatchObject({ code: "billing_unavailable" });
    const unconfPortalErr = await caught(
      unconfiguredService.createPortalSession("user_1"),
      ServiceUnavailableException,
    );
    expect(unconfPortalErr.getResponse()).toMatchObject({ code: "billing_unavailable" });
  });

  it("answers 409 already_plus when the caller already has active Plus", async () => {
    const ds: BillingTxDb = { query: vi.fn(), transaction: vi.fn() };
    const plan = {
      isForTwoOpenFor: vi.fn(async () => false),
      getEntitlement: vi.fn(async (): Promise<EntitlementsResponse> => ({
        plus: true,
        until: null,
        source: "stripe",
        shared: false,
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

  it.each([
    ["active", false],
    ["trialing", false],
    ["canceled", true],
    ["incomplete", true],
    ["past_due", true],
  ])("with a Stripe subscription %s and no Plus yet, opens checkout: %s", async (status, opens) => {
    const customerId = ["cus", randHex()].join("_");
    const ds: BillingTxDb = {
      query: vi.fn(async () => [{ stripe_customer_id: customerId }]),
      transaction: vi.fn(),
    };
    const plan = {
      isForTwoOpenFor: vi.fn(async () => false),
      getEntitlement: vi.fn(async () => ({
        plus: false,
        until: null,
        source: null,
        shared: false,
      })),
    };
    const stripe = makeStripeStub({
      listCustomerSubscriptions: vi.fn(async () => [
        { id: ["sub", randHex()].join("_"), status, isEnding: false },
      ]),
    });
    const service = new BillingService(ds, plan, stripe);

    const checkout = service.createCheckoutSession("user_1", "monthly");
    if (opens) {
      expect((await checkout).url).toBe("https://checkout.stripe.com/session/test");
    } else {
      expect((await caught(checkout, ConflictException)).getResponse()).toEqual({
        code: "plus_confirming",
        message: "Your payment is still being confirmed.",
      });
    }
    expect(stripe.listCustomerSubscriptions).toHaveBeenCalledWith(customerId);
    expect(stripe.expireOpenCheckoutSessions).toHaveBeenCalledExactlyOnceWith(customerId);
    expect(stripe.expireOpenCheckoutSessions).toHaveBeenCalledBefore(
      vi.mocked(stripe.listCustomerSubscriptions),
    );
    expect(stripe.createCheckoutSession).toHaveBeenCalledTimes(opens ? 1 : 0);
  });

  it.each<[string, { status: string; isEnding: boolean; sync: "plus" | "none" | "fails" }, string]>(
    [
      [
        "renews, sync gives Plus",
        { status: "active", isEnding: false, sync: "plus" },
        "already_plus",
      ],
      [
        "renews, sync gives nothing",
        { status: "active", isEnding: false, sync: "none" },
        "plus_confirming",
      ],
      [
        "renews, sync fails",
        { status: "active", isEnding: false, sync: "fails" },
        "plus_confirming",
      ],
      [
        "is ending, sync gives Plus",
        { status: "active", isEnding: true, sync: "plus" },
        "already_plus",
      ],
      [
        "is ending, sync gives nothing",
        { status: "active", isEnding: true, sync: "none" },
        "opens",
      ],
      [
        "is ending, sync fails",
        { status: "active", isEnding: true, sync: "fails" },
        "plus_confirming",
      ],
      [
        "is overdue, sync gives Plus",
        { status: "past_due", isEnding: false, sync: "plus" },
        "already_plus",
      ],
      [
        "is overdue, sync gives nothing",
        { status: "past_due", isEnding: false, sync: "none" },
        "opens",
      ],
    ],
  )("a subscription Flump missed that %s", async (_name, { status, isEnding, sync }, answer) => {
    const customerId = ["cus", randHex()].join("_");
    const subscriptionId = ["sub", randHex()].join("_");
    const ds: BillingTxDb = {
      query: vi.fn(async () => [{ stripe_customer_id: customerId }]),
      transaction: vi.fn(),
    };
    const held = { plus: false };
    const plan = {
      isForTwoOpenFor: vi.fn(async () => false),
      getEntitlement: vi.fn(async () => ({
        plus: held.plus,
        until: null,
        source: null,
        shared: false,
      })),
    };
    const grants = {
      syncSubscription: vi.fn(async () => {
        if (sync === "fails") {
          throw new Error("Stripe did not answer");
        }
        held.plus = sync === "plus";
      }),
    };
    const stripe = makeStripeStub({
      listCustomerSubscriptions: vi.fn(async () => [{ id: subscriptionId, status, isEnding }]),
    });
    const service = new BillingService(ds, plan, stripe, null, grants);
    const checkout = service.createCheckoutSession("user_1", "monthly");
    if (answer === "opens") {
      expect((await checkout).url).toBe("https://checkout.stripe.com/session/test");
    } else {
      const refused = await caught(checkout, ConflictException);
      expect(refused.getResponse()).toMatchObject({ code: answer });
      expect(stripe.createCheckoutSession).not.toHaveBeenCalled();
    }
    expect(grants.syncSubscription).toHaveBeenCalledExactlyOnceWith(subscriptionId, customerId);
  });

  it("creates a customer once without queueing deletion, caches price lookup, and checks out each plan at its own price", async () => {
    const customerId = ["cus", randHex()].join("_");
    const customers = new Map<string, string>();
    const deletions: Array<string> = [];
    const query = vi.fn(async (sql: string, params: Array<unknown> = []) => {
      if (sql.includes('INSERT INTO "billing_customers"')) {
        const uid = String(params[0]);
        if (!customers.has(uid)) {
          customers.set(uid, String(params[1]));
        }
        return [];
      }
      if (sql.includes('INSERT INTO "stripe_customer_deletions"')) {
        deletions.push(String(params[0]));
        return [];
      }
      if (sql.includes('SELECT "stripe_customer_id" FROM "billing_customers"')) {
        const cid = customers.get(String(params[0]));
        return cid ? [{ stripe_customer_id: cid }] : [];
      }
      throw new Error(`Unexpected SQL: ${sql}`);
    });
    const ds: BillingTxDb = {
      query,
      transaction: async (cb) => cb({ query }),
    };
    const plan = {
      isForTwoOpenFor: vi.fn(async () => false),
      getEntitlement: vi.fn(async () => ({
        plus: false,
        until: null,
        source: null,
        shared: false,
      })),
    };
    const stripe = makeStripeStub({
      createCustomer: vi.fn(async () => ({ id: customerId })),
    });
    const cleanup = { kick: vi.fn() };
    const service = new BillingService(ds, plan, stripe, cleanup);

    const monthly = await service.createCheckoutSession("user_1", "monthly");
    expect(monthly.url).toBe("https://checkout.stripe.com/session/test");
    expect(stripe.createCustomer).toHaveBeenCalledWith("user_1");
    expect(deletions).toEqual([]);
    expect(cleanup.kick).not.toHaveBeenCalled();
    expect(stripe.findPriceByLookupKey).toHaveBeenCalledWith("flump_plus_monthly");
    expect(stripe.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({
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
    expect(deletions).toEqual([]);
    expect(cleanup.kick).not.toHaveBeenCalled();

    await service.createCheckoutSession("user_1", "annual");
    expect(stripe.findPriceByLookupKey).toHaveBeenCalledWith("flump_plus_annual");
    expect(stripe.createCheckoutSession).toHaveBeenLastCalledWith(
      expect.objectContaining({ plan: "annual" }),
    );
  });

  it("answers 404 no_billing_customer for portal without a customer, else passes trimmed configuration id", async () => {
    let storedCustomer: string | null = null;
    const ds: BillingTxDb = {
      query: vi.fn(async (sql: string, params: Array<unknown> = []) => {
        if (sql.includes('FROM "billing_customers"') && params[0] === "user_1") {
          return storedCustomer ? [{ stripe_customer_id: storedCustomer }] : [];
        }
        return [];
      }),
      transaction: vi.fn(),
    };
    const plan = { isForTwoOpenFor: vi.fn(async () => false), getEntitlement: vi.fn() };
    const stripe = makeStripeStub();
    const service = new BillingService(ds, plan, stripe);

    const missing = await caught(service.createPortalSession("user_1"), NotFoundException);
    expect(missing.getResponse()).toEqual({
      code: "no_billing_customer",
      message: "No billing account was found.",
    });

    storedCustomer = ["cus", randHex()].join("_");
    vi.stubEnv("STRIPE_PORTAL_CONFIG_ID", "  bpc_trimmed  ");
    const portal = await service.createPortalSession("user_1");
    expect(portal.url).toBe("https://billing.stripe.com/session/test");
    expect(stripe.createPortalSession).toHaveBeenCalledWith({
      customerId: storedCustomer,
      configurationId: "bpc_trimmed",
      returnUrl: "https://app.flump.uk/app/settings?tab=plan",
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
      isForTwoOpenFor: vi.fn(async () => false),
      getEntitlement: vi.fn(async () => ({
        plus: false,
        until: null,
        source: null,
        shared: false,
      })),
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
      isForTwoOpenFor: vi.fn(async () => false),
      getEntitlement: vi.fn(async () => ({
        plus: false,
        until: null,
        source: null,
        shared: false,
      })),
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
            if (sql.includes('SELECT "stripe_customer_id"') && params[0] === "user_1") {
              return [{ stripe_customer_id: winnerId }];
            }
            return [];
          }),
        }),
    };
    const plan = {
      isForTwoOpenFor: vi.fn(async () => false),
      getEntitlement: vi.fn(async () => ({
        plus: false,
        until: null,
        source: null,
        shared: false,
      })),
    };
    const stripe = makeStripeStub({
      createCustomer: vi.fn(async () => ({ id: loserId })),
    });
    const cleanup = { kick: vi.fn() };
    const service = new BillingService(ds, plan, stripe, cleanup);

    await service.createCheckoutSession("user_1", "annual");
    expect(stripe.deleteCustomer).not.toHaveBeenCalled();
    expect(txQueries).toContainEqual({
      sql: expect.stringContaining('INSERT INTO "billing_customers"'),
      params: ["user_1", loserId],
    });
    expect(txQueries.filter((q) => q.sql.includes("stripe_customer_deletions"))).toEqual([
      {
        sql: expect.stringContaining('INSERT INTO "stripe_customer_deletions"'),
        params: [loserId],
      },
    ]);
    expect(stripe.createCheckoutSession).toHaveBeenCalledWith(
      expect.objectContaining({ customerId: winnerId }),
    );
    expect(cleanup.kick).toHaveBeenCalledTimes(1);

    // Omitting StripeCleanup on race-loser and tx-failure paths does not throw
    const noCleanupService = new BillingService(ds, plan, stripe, null);
    await expect(noCleanupService.createCheckoutSession("user_1", "annual")).resolves.toMatchObject(
      {
        url: expect.any(String),
      },
    );
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const failingDs: BillingTxDb = {
      query: vi.fn(async () => []),
      transaction: vi.fn(async () => {
        throw new GoneException({ code: "account_deleted", message: "Account erased." });
      }),
    };
    await caught(
      new BillingService(failingDs, plan, stripe, null).createCheckoutSession("user_1", "monthly"),
      GoneException,
    );
    expect(warnSpy).not.toHaveBeenCalled();
    warnSpy.mockRestore();
  });

  it("delegates getEntitlements, rejects missing WEB_ORIGIN/portal config/null session URL, and expires price cache after 5 minutes", async () => {
    vi.useFakeTimers();
    try {
      vi.setSystemTime(new Date("2026-12-16T10:00:00.000Z"));
      const ds: BillingTxDb = {
        query: vi.fn(async (sql: string) =>
          sql.includes("SELECT EXISTS") ? [{ found: false }] : [{ stripe_customer_id: "cus_1" }],
        ),
        transaction: vi.fn(),
      };
      const expectedEntitlement: EntitlementsResponse = {
        plus: true,
        until: "2027-01-01T00:00:00.000Z",
        source: "stripe",
        shared: false,
      };
      const plan = {
        isForTwoOpenFor: vi.fn(async () => false),
        getEntitlement: vi.fn(async () => expectedEntitlement),
      };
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
        shared: false,
      });
      await caught(service.createCheckoutSession("user_1", "monthly"), ServiceUnavailableException);
      await caught(service.createPortalSession("user_1"), ServiceUnavailableException);
      vi.stubEnv("NODE_ENV", "test");

      // Missing or whitespace/undefined portal config -> 503 billing_unavailable on portal
      vi.stubEnv("WEB_ORIGIN", "https://app.flump.uk");
      vi.stubEnv("STRIPE_PORTAL_CONFIG_ID", "   ");
      await caught(service.createPortalSession("user_1"), ServiceUnavailableException);
      delete process.env.STRIPE_PORTAL_CONFIG_ID;
      await caught(service.createPortalSession("user_1"), ServiceUnavailableException);
      vi.stubEnv("STRIPE_PORTAL_CONFIG_ID", "bpc_test");

      // Null checkout session URL -> 503 billing_unavailable
      vi.mocked(plan.getEntitlement).mockResolvedValue({
        plus: false,
        until: null,
        source: null,
        shared: false,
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
        isForTwoOpenFor: vi.fn(async () => false),
        getEntitlement: vi.fn(async () => ({
          plus: false,
          until: null,
          source: null,
          shared: false,
        })),
      };
      const freshService = new BillingService(ds, freshPlan, stripe);
      await freshService.createCheckoutSession("user_1", "monthly");
      vi.mocked(stripe.findPriceByLookupKey).mockClear();
      await freshService.createCheckoutSession("user_1", "monthly");
      expect(stripe.findPriceByLookupKey).not.toHaveBeenCalled();

      vi.advanceTimersByTime(5 * 60 * 1000 - 1);
      await freshService.createCheckoutSession("user_1", "monthly");
      expect(stripe.findPriceByLookupKey).not.toHaveBeenCalled();

      vi.advanceTimersByTime(1);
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

  describe("the plan for two", () => {
    const configForTwo = ["bpc", "two", randHex()].join("_");
    const itemId = ["si", randHex()].join("_");
    const subId = ["sub", randHex()].join("_");

    /** `grant`: the caller's live Stripe grant, and `priced` what its subscription is sold as. */
    function setUp(opts: {
      open?: boolean;
      grant?: 1 | 2;
      customer?: boolean;
      priced?: string;
      entitlement?: EntitlementsResponse;
    }) {
      const query = vi.fn(async (sql: string) => {
        if (sql.includes("SELECT EXISTS")) {
          return [{ found: opts.grant === 2 }];
        }
        if (sql.includes('FROM "entitlement_grants"')) {
          return opts.grant === 1 ? [{ provider_ref: subId }] : [];
        }
        return opts.customer === false ? [] : [{ stripe_customer_id: "cus_1" }];
      });
      const plan = {
        isForTwoOpenFor: vi.fn(async () => opts.open ?? true),
        getEntitlement: vi.fn(
          async (): Promise<EntitlementsResponse> =>
            opts.entitlement ?? { plus: false, until: null, source: null, shared: false },
        ),
      };
      const stripe = makeStripeStub({
        retrieveSubscription: vi.fn(async (id: string) => ({
          id,
          customer: "cus_1",
          status: "active",
          items: {
            data: [{ id: itemId, price: { lookup_key: opts.priced ?? "flump_plus_monthly" } }],
          },
        })),
      });
      const ds: BillingTxDb = { query, transaction: vi.fn() };
      return { service: new BillingService(ds, plan, stripe), stripe };
    }

    beforeEach(() => {
      vi.stubEnv("STRIPE_PORTAL_CONFIG_ID", "bpc_one");
      vi.stubEnv("STRIPE_PORTAL_FOR_TWO_CONFIG_ID", configForTwo);
    });

    it("sells it at its own prices, and only to somebody it is open to", async () => {
      const { service, stripe } = setUp({});
      await service.createCheckoutSession("user_1", "monthly", 2);
      await service.createCheckoutSession("user_1", "annual", 2);
      expect(vi.mocked(stripe.findPriceByLookupKey).mock.calls).toEqual([
        ["flump_plus_two_monthly"],
        ["flump_plus_two_annual"],
      ]);

      const closed = setUp({ open: false });
      const err = await caught(
        closed.service.createCheckoutSession("user_1", "monthly", 2),
        NotFoundException,
      );
      expect(err.getResponse()).toMatchObject({ code: "feature_disabled" });
      expect(closed.stripe.createCheckoutSession).not.toHaveBeenCalled();
      await expect(
        closed.service.createCheckoutSession("user_1", "monthly"),
      ).resolves.toMatchObject({ url: expect.any(String) });
    });

    it("lets the second person on somebody else's plan buy their own", async () => {
      const { service } = setUp({
        entitlement: {
          plus: true,
          until: "2027-01-20T00:00:00.000Z",
          source: null,
          shared: true,
        },
      });
      await expect(service.createCheckoutSession("user_1", "monthly")).resolves.toMatchObject({
        url: expect.any(String),
      });
    });

    it("shows Stripe's page with the plan for two only to somebody offered it or paying for it", async () => {
      for (const [opts, configurationId] of [
        [{ open: true }, configForTwo],
        [{ open: false, grant: 2 }, configForTwo],
        [{ open: false, grant: 1 }, "bpc_one"],
      ] as const) {
        const { service, stripe } = setUp(opts);
        await service.createPortalSession("user_1");
        expect(stripe.createPortalSession).toHaveBeenCalledWith(
          expect.objectContaining({ configurationId }),
        );
      }
      // Until the second configuration is made, everyone gets the first.
      vi.stubEnv("STRIPE_PORTAL_FOR_TWO_CONFIG_ID", " ");
      const { service, stripe } = setUp({ open: true });
      await service.createPortalSession("user_1");
      expect(stripe.createPortalSession).toHaveBeenCalledWith(
        expect.objectContaining({ configurationId: "bpc_one" }),
      );
    });

    it("changes a single plan on Stripe's own page, naming the caller's subscription", async () => {
      const { service, stripe } = setUp({ grant: 1 });
      vi.mocked(stripe.findPriceByLookupKey).mockResolvedValue({ id: "price_two" });
      expect(await service.createChangeToTwoSession("user_1", "annual")).toEqual({
        url: "https://billing.stripe.com/session/change",
      });
      expect(stripe.findPriceByLookupKey).toHaveBeenCalledWith("flump_plus_two_annual");
      expect(stripe.createPlanChangeSession).toHaveBeenCalledWith({
        customerId: "cus_1",
        configurationId: configForTwo,
        returnUrl: "https://app.flump.uk/app/settings?tab=plan",
        subscriptionId: subId,
        itemId,
        priceId: "price_two",
      });
    });

    it("moves a year's plan to the year for two, and needs the second portal configuration", async () => {
      const { service, stripe } = setUp({ grant: 1, priced: "flump_plus_annual" });
      await expect(service.createChangeToTwoSession("user_1", "annual")).resolves.toMatchObject({
        url: expect.any(String),
      });
      vi.mocked(stripe.createPlanChangeSession).mockClear();
      vi.stubEnv("STRIPE_PORTAL_FOR_TWO_CONFIG_ID", "");
      await caught(
        service.createChangeToTwoSession("user_1", "annual"),
        ServiceUnavailableException,
      );
      expect(stripe.createPlanChangeSession).not.toHaveBeenCalled();
    });

    it("answers 409 plan_change_unavailable with no single plan paid through Stripe", async () => {
      for (const opts of [
        {},
        { grant: 2 },
        { grant: 1, customer: false },
        { grant: 1, priced: "flump_plus_two_monthly" },
        { grant: 1, priced: "something_else" },
        // Asked for monthly below: from a year it would not start until the year ends.
        { grant: 1, priced: "flump_plus_annual" },
      ] as const) {
        const { service, stripe } = setUp(opts);
        const err = await caught(
          service.createChangeToTwoSession("user_1", "monthly"),
          ConflictException,
        );
        expect(err.getResponse()).toMatchObject({ code: "plan_change_unavailable" });
        expect(stripe.createPlanChangeSession).not.toHaveBeenCalled();
      }
    });
  });
});
