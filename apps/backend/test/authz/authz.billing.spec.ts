import { randomBytes } from "node:crypto";
import {
  BillingSessionUrlResponse,
  CreateMcpTokenResponse,
  EntitlementsResponse,
  RevenueCatWebhookResponse,
  StripeWebhookResponse,
} from "@flump/api-contract";
import { getUkCalendarDate } from "@flump/finance-engine";
import request from "supertest";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import type { RevenueCatEvent } from "../../src/billing/revenuecat";
import { RevenueCatCleanup } from "../../src/billing/revenuecat-cleanup";
import { REVENUECAT_CLIENT } from "../../src/billing/revenuecat.client";
import type { RevenueCatClient } from "../../src/billing/revenuecat.client";
import { StripeCleanup } from "../../src/billing/stripe-cleanup";
import { BILLING_STRIPE_CLIENT } from "../../src/billing/stripe.client";
import type { BillingStripeClient, BillingStripeEvent } from "../../src/billing/stripe.client";
import { BankConnection } from "../../src/entities/bank-connection.entity";
import { EntitlementGrant } from "../../src/entities/entitlement-grant.entity";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import { AccountDeletionService } from "../../src/modules/privacy/account-deletion.service";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, shareWithAi, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness } from "./support";

vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

const dbMode = resolveDbTestMode(process.env);
const randHex = () => randomBytes(6).toString("hex");
const tok = (prefix: string) => [prefix, randHex()].join("_");

const WebhookEventBody = z.object({
  id: z.string(),
  type: z.string(),
  data: z
    .object({
      object: z.object({ id: z.unknown().optional() }).optional(),
    })
    .optional(),
});

describe.skipIf(dbMode === "skip")("authz: Flump Plus billing & paywalls (real Postgres)", () => {
  let h: AuthzHarness;
  const exercised = new Set<string>();

  const testSecretKey = ["rk", "test", randHex()].join("_");
  const testWebhookSecret = ["whsec", randHex()].join("_");
  const testPortalConfig = ["bpc", randHex()].join("_");

  let nextCusId = "";
  let nextSubId = "";
  let nextPiId = "";
  let nextChargeId = "";
  let hasPaid = true;
  let isEnding = false;
  let subStatus = "active";
  let subLookupKey = "flump_plus_monthly";
  let subPeriodEndSec = Math.floor(Date.now() / 1000) + 30 * 86_400;
  let disputeStatus = "needs_response";
  let verifyShouldFail = false;
  const canceledSubscriptions: Array<string> = [];
  const deletedCustomers: Array<string> = [];
  const deletedRevenueCatCustomers: Array<string> = [];

  const fakeRevenueCat: RevenueCatClient = {
    deleteCustomer: async (appUserId) => {
      deletedRevenueCatCustomers.push(appUserId);
      return "gone";
    },
  };

  const fakeStripe: BillingStripeClient = {
    createCustomer: async () => ({ id: nextCusId || tok("cus") }),
    findPriceByLookupKey: async (lookupKey) => ({ id: tok(`price_${lookupKey}`) }),
    createCheckoutSession: async (input) => ({
      id: tok("cs_test"),
      url: `https://checkout.stripe.test/pay/${input.plan}`,
    }),
    createPortalSession: async () => ({ url: "https://billing.stripe.test/portal" }),
    createPlanChangeSession: async () => ({ url: "https://billing.stripe.test/change" }),
    verifyWebhookEvent: async (rawBody, signature) => {
      if (verifyShouldFail || !signature.startsWith("t=1,v1=")) {
        return null;
      }
      return WebhookEventBody.parse(JSON.parse(rawBody.toString("utf8")));
    },
    retrieveCheckoutSession: async (sessionId) => ({
      id: sessionId,
      mode: "subscription",
      customer: nextCusId,
      subscription: nextSubId || null,
      client_reference_id: USER_A,
      metadata: { user_id: USER_A, plan: "monthly" },
    }),
    retrieveSubscription: async (subscriptionId) => ({
      id: subscriptionId,
      customer: nextCusId,
      status: subStatus,
      metadata: { user_id: USER_A, plan: "monthly" },
      items: {
        data: [
          {
            id: "si_1",
            current_period_end: subPeriodEndSec,
            price: { lookup_key: subLookupKey },
          },
        ],
      },
    }),
    findRenewal: async () => null,
    retrieveInvoice: async (invoiceId) => ({
      id: invoiceId,
      customer: nextCusId,
      parent: { subscription_details: { subscription: nextSubId } },
    }),
    retrieveCharge: async (chargeId) => ({
      id: chargeId,
      customer: nextCusId,
      payment_intent: nextPiId,
    }),
    retrieveDispute: async (disputeId) => ({
      id: disputeId,
      charge: nextChargeId,
      status: disputeStatus,
    }),
    findPaymentIntentInvoiceId: async () => (nextSubId ? tok("in") : null),
    retrieveEarlyFraudWarning: async (warningId) => ({
      id: warningId,
      charge: nextChargeId,
      fraud_type: "unauthorized_use_of_card",
    }),
    expireOpenCheckoutSessions: async () => undefined,
    listCustomerSubscriptions: async () =>
      hasPaid ? [{ id: nextSubId, status: "active", isEnding }] : [],
    cancelSubscription: async (id) => {
      canceledSubscriptions.push(id);
    },
    deleteCustomer: async (id) => {
      deletedCustomers.push(id);
    },
  };

  const setFeature = async (key: string, state: "off" | "testers" | "on") => {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ($1, $2)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [key, state],
    );
    h.app.get(FeatureStatesService).forget();
  };

  const grantPlusRow = async (
    userId: string,
    opts: {
      source?: "stripe" | "app_store" | "play" | "manual";
      plan?: "monthly" | "annual" | "manual";
      currentPeriodEnd?: Date | null;
      status?: "active" | "ended";
    } = {},
  ) => {
    await h.dataSource.getRepository(EntitlementGrant).insert({
      userId,
      source: opts.source ?? "manual",
      plan: opts.plan ?? "manual",
      providerRef: tok("grant"),
      status: opts.status ?? "active",
      currentPeriodEnd: opts.currentPeriodEnd === undefined ? null : opts.currentPeriodEnd,
      endedReason: null,
    });
  };

  // null sends no Stripe-Signature header at all (undefined would take the default signature).
  const sendWebhook = (
    event: BillingStripeEvent,
    signature: string | null = `t=1,v1=${randHex()}`,
  ) => {
    let req = request(h.app.getHttpServer())
      .post("/webhooks/stripe")
      .set("Content-Type", "application/json");
    if (signature !== null) {
      req = req.set("stripe-signature", signature);
    }
    return req.send(JSON.stringify(event));
  };

  const entitlementsOf = async (token: string) =>
    parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", token)).body);

  beforeAll(async () => {
    h = await bootAuthzHarness({
      env: {
        STRIPE_SECRET_KEY: testSecretKey,
        STRIPE_WEBHOOK_SECRET: testWebhookSecret,
        STRIPE_PORTAL_CONFIG_ID: testPortalConfig,
        STRIPE_PORTAL_FOR_TWO_CONFIG_ID: testPortalConfig,
        WEB_ORIGIN: "https://app.flump.uk",
      },
      overrides: (builder) =>
        builder
          .overrideProvider(BILLING_STRIPE_CLIENT)
          .useValue(fakeStripe)
          .overrideProvider(REVENUECAT_CLIENT)
          .useValue(fakeRevenueCat),
    });
  }, 60_000);

  afterAll(async () => {
    const matrixBilling = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.spec === "billing")
      .map(([key]) => key)
      .sort();
    expect([...exercised].sort()).toEqual(matrixBilling);
    await h?.close();
  });

  beforeEach(async () => {
    await truncateAll(h.dataSource);
    await shareWithAi(h.dataSource, [USER_A, USER_B]);
    // Tombstones were truncated: drop the guard's cached "erased" answers with them.
    h.app.get(AccountDeletionService).clearErasedCache();
    await h.resetRateLimits();
    h.app.get(FeatureStatesService).forget();
    process.env.STRIPE_SECRET_KEY = testSecretKey;
    process.env.STRIPE_WEBHOOK_SECRET = testWebhookSecret;
    process.env.STRIPE_PORTAL_CONFIG_ID = testPortalConfig;
    nextCusId = tok("cus");
    nextSubId = tok("sub");
    nextPiId = "";
    nextChargeId = tok("ch");
    hasPaid = true;
    isEnding = false;
    subStatus = "active";
    subLookupKey = "flump_plus_monthly";
    subPeriodEndSec = Math.floor(Date.now() / 1000) + 30 * 86_400;
    disputeStatus = "needs_response";
    verifyShouldFail = false;
    canceledSubscriptions.length = 0;
    deletedCustomers.length = 0;
  });

  describe("billing endpoints", () => {
    it("GET /me/entitlements enforces auth and always reports truthfully even when plus flag is off", async () => {
      expect((await h.call("get", "/me/entitlements")).status).toBe(401);
      expect(
        parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", h.tokens.a)).body),
      ).toEqual({ plus: false, until: null, source: null, shared: false });

      const futureEnd = new Date("2028-06-01T00:00:00.000Z");
      await grantPlusRow(USER_A, {
        source: "stripe",
        plan: "annual",
        currentPeriodEnd: futureEnd,
      });

      const res = await h.call("get", "/me/entitlements", h.tokens.a);
      expect(res.status).toBe(200);
      expect(parseBody(EntitlementsResponse, res.body)).toEqual({
        plus: true,
        until: futureEnd.toISOString(),
        source: "stripe",
        shared: false,
      });
      exercised.add("GET /me/entitlements");
    });

    it("gives Plus to someone whose payment message was lost, instead of a second checkout", async () => {
      await setFeature("plus", "on");
      hasPaid = false;
      const first = await h.call("post", "/billing/checkout", h.tokens.a, { plan: "monthly" });
      expect(first.status).toBe(200);
      hasPaid = true;
      const second = await h.call("post", "/billing/checkout", h.tokens.a, { plan: "monthly" });
      expect(second.status).toBe(409);
      expect(second.body).toMatchObject({ code: "already_plus" });
      expect((await h.call("get", "/me/entitlements", h.tokens.a)).body).toMatchObject({
        plus: true,
        source: "stripe",
        shared: false,
      });
      expect((await h.call("get", "/me/entitlements", h.tokens.b)).body).toMatchObject({
        plus: false,
      });
    });

    it("checkout, portal and change to two respect plus gate, unconfigured 503, 409, 404 and happy paths", async () => {
      hasPaid = false;
      expect(
        (await h.call("post", "/billing/checkout", undefined, { plan: "monthly" })).status,
      ).toBe(401);
      expect((await h.call("post", "/billing/portal")).status).toBe(401);

      // With plus flag off (default), checkout & portal return 404 feature_disabled.
      const offCheckout = await h.call("post", "/billing/checkout", h.tokens.a, {
        plan: "monthly",
      });
      expect(offCheckout.status).toBe(404);
      expect(offCheckout.body).toMatchObject({ code: "feature_disabled" });
      const offPortal = await h.call("post", "/billing/portal", h.tokens.a);
      expect(offPortal.status).toBe(404);
      expect(offPortal.body).toMatchObject({ code: "feature_disabled" });

      await setFeature("plus", "on");

      // Missing Stripe config -> 503 billing_unavailable
      delete process.env.STRIPE_SECRET_KEY;
      const unconfCheckout = await h.call("post", "/billing/checkout", h.tokens.a, {
        plan: "monthly",
      });
      expect(unconfCheckout.status).toBe(503);
      expect(unconfCheckout.body).toMatchObject({ code: "billing_unavailable" });
      const unconfPortal = await h.call("post", "/billing/portal", h.tokens.a);
      expect(unconfPortal.status).toBe(503);
      expect(unconfPortal.body).toMatchObject({ code: "billing_unavailable" });
      process.env.STRIPE_SECRET_KEY = testSecretKey;

      // No Stripe customer yet -> portal 404 no_billing_customer
      const noCustomer = await h.call("post", "/billing/portal", h.tokens.a);
      expect(noCustomer.status).toBe(404);
      expect(noCustomer.body).toMatchObject({ code: "no_billing_customer" });

      // Checkout creates session + billing_customers row
      const okCheckout = await h.call("post", "/billing/checkout", h.tokens.a, { plan: "annual" });
      expect(okCheckout.status).toBe(200);
      expect(parseBody(BillingSessionUrlResponse, okCheckout.body)).toEqual({
        url: "https://checkout.stripe.test/pay/annual",
      });

      hasPaid = true;
      subLookupKey = "not_flump_plus";
      const confirming = await h.call("post", "/billing/checkout", h.tokens.a, { plan: "monthly" });
      expect(confirming.status).toBe(409);
      expect(confirming.body).toMatchObject({ code: "plus_confirming" });
      expect((await h.call("get", "/me/entitlements", h.tokens.a)).body).toMatchObject({
        plus: false,
      });
      isEnding = true;
      const cancelled = await h.call("post", "/billing/checkout", h.tokens.a, { plan: "monthly" });
      expect(cancelled.status).toBe(200);
      isEnding = false;
      hasPaid = false;
      subLookupKey = "flump_plus_monthly";

      // Portal works now that billing_customers row exists
      const okPortal = await h.call("post", "/billing/portal", h.tokens.a);
      expect(okPortal.status).toBe(200);
      expect(parseBody(BillingSessionUrlResponse, okPortal.body)).toEqual({
        url: "https://billing.stripe.test/portal",
      });

      // Active Plus -> 409 already_plus on checkout
      await grantPlusRow(USER_A, {
        source: "stripe",
        plan: "annual",
        currentPeriodEnd: new Date("2028-06-01T00:00:00.000Z"),
      });
      // DB check constraint rejects subscription grants with null current_period_end
      await expect(
        grantPlusRow(USER_B, { source: "stripe", plan: "monthly", currentPeriodEnd: null }),
      ).rejects.toThrow("CHK_entitlement_grants_period_end");
      const dupCheckout = await h.call("post", "/billing/checkout", h.tokens.a, {
        plan: "monthly",
      });
      expect(dupCheckout.status).toBe(409);
      expect(dupCheckout.body).toMatchObject({ code: "already_plus" });

      // The plan for two is closed until its own switch opens: buying it and moving to it are not
      // found, and the plan for one still sells.
      const changeToTwo = (token?: string) =>
        h.call("post", "/billing/change-to-two", token, { plan: "monthly" });
      expect((await changeToTwo()).status).toBe(401);
      const buyTwo = () =>
        h.call("post", "/billing/checkout", h.tokens.b, { plan: "monthly", people: 2 });
      for (const res of [await buyTwo(), await changeToTwo(h.tokens.a)]) {
        expect(res.status).toBe(404);
        expect(res.body).toMatchObject({ code: "feature_disabled" });
      }
      await setFeature("plusForTwo", "on");
      nextCusId = tok("cus");
      expect((await buyTwo()).status).toBe(200);
      // A pays by Stripe; the page names A's own subscription. B has nothing to change.
      const change = await changeToTwo(h.tokens.a);
      expect(change.status).toBe(200);
      expect(parseBody(BillingSessionUrlResponse, change.body)).toEqual({
        url: "https://billing.stripe.test/change",
      });
      const nothing = await changeToTwo(h.tokens.b);
      expect(nothing.status).toBe(409);
      expect(nothing.body).toMatchObject({ code: "plan_change_unavailable" });

      exercised.add("POST /billing/checkout");
      exercised.add("POST /billing/portal");
      exercised.add("POST /billing/change-to-two");
    });
  });

  describe("Stripe webhook & erasure fence", () => {
    it("verifies signature, processes checkout/unknown idempotently, and blocks erased users", async () => {
      // Missing signature -> 400, nothing written
      const missingSig = await sendWebhook(
        { id: tok("evt"), type: "invoice.paid", data: {} },
        null,
      );
      expect(missingSig.status).toBe(400);

      // Bad signature -> 400
      verifyShouldFail = true;
      const badSig = await sendWebhook({
        id: tok("evt"),
        type: "invoice.paid",
        data: { object: { id: "in_1" } },
      });
      expect(badSig.status).toBe(400);
      verifyShouldFail = false;

      // The Stripe customer POST /billing/checkout links to USER_A: erasure finds the
      // user through it (the fake charge carries no metadata).
      await h.dataSource.query(
        `INSERT INTO "billing_customers" ("user_id", "stripe_customer_id") VALUES ($1, $2)`,
        [USER_A, nextCusId],
      );

      // Subscription grant via checkout.session.completed (re-fetches session & subscription)
      const evt1 = {
        id: tok("evt"),
        type: "checkout.session.completed",
        data: { object: { id: tok("cs") } },
      };
      const ok1 = await sendWebhook(evt1);
      expect(ok1.status).toBe(200);
      expect(parseBody(StripeWebhookResponse, ok1.body)).toEqual({ received: true });
      expect(
        parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", h.tokens.a)).body)
          .plus,
      ).toBe(true);

      // Duplicate event id -> 200 and no duplicate side effects
      subStatus = "canceled";
      const dup = await sendWebhook(evt1);
      expect(dup.status).toBe(200);
      expect(
        parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", h.tokens.a)).body)
          .plus,
      ).toBe(true);

      // Unknown event type -> 200 recorded & ignored
      const unk = await sendWebhook({
        id: tok("evt"),
        type: "customer.updated",
        data: { object: { id: nextCusId } },
      });
      expect(unk.status).toBe(200);
      expect(parseBody(StripeWebhookResponse, unk.body)).toEqual({ received: true });

      // Subscription ended via invoice.payment_failed re-sync (subStatus is canceled above)
      const subRows = await h.dataSource.query<Array<{ provider_ref: string }>>(
        `SELECT provider_ref FROM entitlement_grants WHERE plan = 'monthly' LIMIT 1`,
      );
      nextSubId = subRows[0]?.provider_ref ?? "";
      expect(nextSubId).not.toBe("");
      await sendWebhook({
        id: tok("evt"),
        type: "invoice.payment_failed",
        data: { object: { id: tok("in") } },
      });
      expect(
        parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", h.tokens.a)).body)
          .plus,
      ).toBe(false);

      // Erasure queues Stripe cleanup and blocks future webhook resurrection
      const delRes = await h.call("delete", "/user-profile", h.tokens.a, {
        confirmation: "DELETE",
      });
      expect(delRes.status).toBe(200);
      await h.app.get(StripeCleanup).run();
      expect(deletedCustomers).toContain(nextCusId);

      subStatus = "active";
      await sendWebhook({
        id: tok("evt"),
        type: "customer.subscription.updated",
        data: { object: { id: nextSubId } },
      });
      const grantsAfterDelete = await h.dataSource.query<Array<{ count: string }>>(
        `SELECT count(*)::text AS count FROM entitlement_grants WHERE user_id = $1`,
        [USER_A],
      );
      expect(Number(grantsAfterDelete[0]?.count)).toBe(0);

      exercised.add("POST /webhooks/stripe");
    });

    it("ends a subscription grant on a lost chargeback, cancels it, and a later subscription.updated never revives it", async () => {
      nextPiId = tok("pi");
      await h.dataSource.query(
        `INSERT INTO "billing_customers" ("user_id", "stripe_customer_id") VALUES ($1, $2)`,
        [USER_A, nextCusId],
      );
      await sendWebhook({
        id: tok("evt"),
        type: "customer.subscription.created",
        data: { object: { id: nextSubId } },
      });
      const grantRow = () =>
        h.dataSource.query<Array<{ status: string; ended_reason: string | null }>>(
          `SELECT "status", "ended_reason" FROM "entitlement_grants" WHERE "provider_ref" = $1`,
          [nextSubId],
        );
      expect(await grantRow()).toEqual([{ status: "active", ended_reason: null }]);

      // Won: nothing changes.
      disputeStatus = "won";
      await sendWebhook({
        id: tok("evt"),
        type: "charge.dispute.closed",
        data: { object: { id: tok("dp") } },
      });
      expect(await grantRow()).toEqual([{ status: "active", ended_reason: null }]);
      expect(canceledSubscriptions).toEqual([]);

      disputeStatus = "lost";
      const lost = await sendWebhook({
        id: tok("evt"),
        type: "charge.dispute.closed",
        data: { object: { id: tok("dp") } },
      });
      expect(lost.status).toBe(200);
      expect(await grantRow()).toEqual([{ status: "ended", ended_reason: "dispute_lost" }]);
      expect(canceledSubscriptions).toEqual([nextSubId]);

      // Stripe still reports active (fake): the SQL guard keeps the grant ended.
      await sendWebhook({
        id: tok("evt"),
        type: "customer.subscription.updated",
        data: { object: { id: nextSubId } },
      });
      expect(await grantRow()).toEqual([{ status: "ended", ended_reason: "dispute_lost" }]);
      expect(
        parseBody(EntitlementsResponse, (await h.call("get", "/me/entitlements", h.tokens.a)).body)
          .plus,
      ).toBe(false);

      const audits = await h.dataSource.query<Array<{ status: string }>>(
        `SELECT "metadata"->>'status' AS "status" FROM "audit_events"
         WHERE "action" = 'billing.dispute_closed' AND "user_id" = $1 ORDER BY "created_at"`,
        [USER_A],
      );
      expect(audits.map((a) => a.status).sort()).toEqual(["lost", "won"]);
    });
  });

  describe("RevenueCat webhook (App Store and Google Play)", () => {
    const rcSecret = ["Bearer", randHex()].join(" ");
    const day = 86_400_000;
    const sendRc = (event: Partial<RevenueCatEvent>, auth: string | null = rcSecret) => {
      let req = request(h.app.getHttpServer())
        .post("/webhooks/revenuecat")
        .set("Content-Type", "application/json");
      if (auth !== null) {
        req = req.set("Authorization", auth);
      }
      return req.send(JSON.stringify({ api_version: "1.0", event }));
    };
    const rcEvent = (overrides: Partial<RevenueCatEvent> = {}): RevenueCatEvent => ({
      id: tok("rcevt"),
      type: "INITIAL_PURCHASE",
      app_user_id: USER_A,
      product_id: "flump_plus_monthly",
      store: "APP_STORE",
      environment: "SANDBOX",
      expiration_at_ms: Date.now() + 30 * day,
      original_transaction_id: tok("otx"),
      ...overrides,
    });

    it("needs the secret, grants and ends store Plus idempotently, never revives a refund, and blocks erased users", async () => {
      // Unset secret -> 503; wrong or missing Authorization -> 401; nothing written
      delete process.env.REVENUECAT_WEBHOOK_AUTH;
      expect((await sendRc(rcEvent())).status).toBe(503);
      process.env.REVENUECAT_WEBHOOK_AUTH = rcSecret;
      expect((await sendRc(rcEvent(), `${rcSecret}x`)).status).toBe(401);

      // Sandbox events are recorded and ignored unless REVENUECAT_ALLOW_SANDBOX is exactly "true"
      delete process.env.REVENUECAT_ALLOW_SANDBOX;
      const ignoredSandbox = rcEvent();
      expect((await sendRc(ignoredSandbox)).status).toBe(200);
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);
      const recorded = await h.dataSource.query<Array<{ count: string }>>(
        `SELECT count(*)::text AS count FROM billing_events WHERE event_id = $1`,
        [`revenuecat:${ignoredSandbox.id}`],
      );
      expect(Number(recorded[0]?.count)).toBe(1);
      process.env.REVENUECAT_ALLOW_SANDBOX = "true";
      expect((await sendRc(rcEvent(), null)).status).toBe(401);
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);

      // Purchase -> Plus from app_store until expiration_at_ms; a duplicate delivery is a no-op
      const otx = tok("otx");
      const firstEnd = Date.now() + 30 * day;
      const purchase = rcEvent({ original_transaction_id: otx, expiration_at_ms: firstEnd });
      const ok = await sendRc(purchase);
      expect(ok.status).toBe(200);
      expect(parseBody(RevenueCatWebhookResponse, ok.body)).toEqual({ received: true });
      expect((await sendRc(purchase)).status).toBe(200);
      expect(await entitlementsOf(h.tokens.a)).toEqual({
        plus: true,
        until: new Date(firstEnd).toISOString(),
        source: "app_store",
        shared: false,
      });

      // Renewal moves the end forward; a stale renewal with an earlier end does not move it back
      const renewedEnd = firstEnd + 30 * day;
      await sendRc(
        rcEvent({ type: "RENEWAL", original_transaction_id: otx, expiration_at_ms: renewedEnd }),
      );
      await sendRc(
        rcEvent({ type: "RENEWAL", original_transaction_id: otx, expiration_at_ms: firstEnd }),
      );
      expect((await entitlementsOf(h.tokens.a)).until).toBe(new Date(renewedEnd).toISOString());

      // Refund ends Plus; a stale renewal (bought before the refund, or with no purchase time)
      // never reactivates it
      const refundedAt = Date.now() - day;
      await sendRc(
        rcEvent({
          type: "CANCELLATION",
          cancel_reason: "CUSTOMER_SUPPORT",
          original_transaction_id: otx,
          expiration_at_ms: renewedEnd,
          event_timestamp_ms: refundedAt,
        }),
      );
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);
      await sendRc(
        rcEvent({
          type: "RENEWAL",
          original_transaction_id: otx,
          expiration_at_ms: renewedEnd + 30 * day,
        }),
      );
      await sendRc(
        rcEvent({
          type: "RENEWAL",
          original_transaction_id: otx,
          expiration_at_ms: renewedEnd + 30 * day,
          purchased_at_ms: refundedAt - 1,
        }),
      );
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);

      // Subscribing again in the same App Store group keeps the original_transaction_id: a purchase
      // made after the refund reactivates the grant
      const resubEnd = Date.now() + 30 * day;
      await sendRc(
        rcEvent({
          type: "RENEWAL",
          original_transaction_id: otx,
          expiration_at_ms: resubEnd,
          purchased_at_ms: refundedAt + 1,
        }),
      );
      expect(await entitlementsOf(h.tokens.a)).toEqual({
        plus: true,
        until: new Date(resubEnd).toISOString(),
        source: "app_store",
        shared: false,
      });

      // A reversed refund restores the grant; it ends again on a second refund
      await sendRc(
        rcEvent({
          type: "CANCELLATION",
          cancel_reason: "CUSTOMER_SUPPORT",
          original_transaction_id: otx,
          event_timestamp_ms: Date.now(),
        }),
      );
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);
      await sendRc(
        rcEvent({
          type: "REFUND_REVERSED",
          original_transaction_id: otx,
          expiration_at_ms: resubEnd,
        }),
      );
      expect((await entitlementsOf(h.tokens.a)).until).toBe(new Date(resubEnd).toISOString());
      await sendRc(
        rcEvent({
          type: "CANCELLATION",
          cancel_reason: "CUSTOMER_SUPPORT",
          original_transaction_id: otx,
          event_timestamp_ms: Date.now(),
        }),
      );
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);

      // Expiration ends a Play subscription; a stale renewal for the same period does not revive it
      const playTx = tok("GPA");
      const playEnd = Date.now() + 5 * day;
      const play = {
        store: "PLAY_STORE",
        product_id: "flump_plus_annual:annual",
        original_transaction_id: playTx,
      };
      await sendRc(rcEvent({ ...play, expiration_at_ms: playEnd }));
      expect((await entitlementsOf(h.tokens.a)).source).toBe("play");
      await sendRc(rcEvent({ ...play, type: "EXPIRATION", expiration_at_ms: playEnd }));
      await sendRc(rcEvent({ ...play, type: "RENEWAL", expiration_at_ms: playEnd }));
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);
      // A reversed refund never revives a grant that only expired
      await sendRc(rcEvent({ ...play, type: "REFUND_REVERSED", expiration_at_ms: playEnd + day }));
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);

      // A one-off purchase grants nothing: Plus is sold only as a subscription
      await sendRc(
        rcEvent({
          type: "NON_RENEWING_PURCHASE",
          product_id: "flump_plus_lifetime",
          expiration_at_ms: null,
        }),
      );
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);

      // A new annual subscription on the App Store
      const appStoreEnd = Date.now() + 400 * day;
      await sendRc(
        rcEvent({
          product_id: "flump_plus_annual",
          original_transaction_id: tok("otx"),
          expiration_at_ms: appStoreEnd,
        }),
      );
      const appStorePlus = {
        plus: true,
        until: new Date(appStoreEnd).toISOString(),
        source: "app_store",
        shared: false,
      };
      expect(await entitlementsOf(h.tokens.a)).toEqual(appStorePlus);

      // TRANSFER moves user A's store grants to user B
      await sendRc(
        rcEvent({ type: "TRANSFER", transferred_from: [USER_A], transferred_to: [USER_B] }),
      );
      expect((await entitlementsOf(h.tokens.a)).plus).toBe(false);
      expect(await entitlementsOf(h.tokens.b)).toEqual(appStorePlus);

      // An anonymous app user id falls back to a known Flump alias
      const aliasTx = tok("otx");
      await sendRc(
        rcEvent({
          app_user_id: "$RCAnonymousID:abc",
          aliases: ["$RCAnonymousID:abc", USER_B],
          original_transaction_id: aliasTx,
        }),
      );
      const aliasGrant = await h.dataSource.query<Array<{ user_id: string }>>(
        `SELECT user_id FROM entitlement_grants WHERE provider_ref = $1`,
        [aliasTx],
      );
      expect(aliasGrant).toEqual([{ user_id: USER_B }]);

      // Anonymous ids with no Flump alias, and unknown app user ids, write nothing
      await sendRc(rcEvent({ app_user_id: "$RCAnonymousID:abc" }));
      await sendRc(rcEvent({ app_user_id: tok("user_unknown") }));
      const strays = await h.dataSource.query<Array<{ count: string }>>(
        `SELECT count(*)::text AS count FROM entitlement_grants WHERE user_id NOT IN ($1, $2)`,
        [USER_A, USER_B],
      );
      expect(Number(strays[0]?.count)).toBe(0);

      // Deleting B removes the store grants with the account, and later events write nothing
      const delRes = await h.call("delete", "/user-profile", h.tokens.b, {
        confirmation: "DELETE",
      });
      expect(delRes.status).toBe(200);
      // The erasure deletes B's RevenueCat customer, and an event that still names B does so again
      await h.app.get(RevenueCatCleanup).run();
      expect(deletedRevenueCatCustomers).toEqual([USER_B]);
      await sendRc(rcEvent({ app_user_id: USER_B }));
      await h.app.get(RevenueCatCleanup).run();
      expect(deletedRevenueCatCustomers).toEqual([USER_B, USER_B]);
      const afterDelete = await h.dataSource.query<Array<{ count: string }>>(
        `SELECT count(*)::text AS count FROM entitlement_grants WHERE user_id = $1`,
        [USER_B],
      );
      expect(Number(afterDelete[0]?.count)).toBe(0);

      exercised.add("POST /webhooks/revenuecat");
      delete process.env.REVENUECAT_ALLOW_SANDBOX;
    });
  });

  it("counts a move up to two people once it is paid for, not while the payment is late", async () => {
    await h.dataSource.query(
      `INSERT INTO "billing_customers" ("user_id", "stripe_customer_id") VALUES ($1, $2)`,
      [USER_A, nextCusId],
    );
    const people = async (status: string, lookupKey: string) => {
      subStatus = status;
      subLookupKey = lookupKey;
      await sendWebhook({
        id: tok("evt"),
        type: "customer.subscription.updated",
        data: { object: { id: nextSubId } },
      });
      const [row] = await h.dataSource.query<Array<{ people: number; status: string }>>(
        `SELECT "people", "status" FROM "entitlement_grants" WHERE "provider_ref" = $1`,
        [nextSubId],
      );
      return row;
    };
    expect(await people("active", "flump_plus_monthly")).toEqual({ people: 1, status: "active" });
    expect(await people("past_due", "flump_plus_two_monthly")).toEqual({
      people: 1,
      status: "active",
    });
    expect(await people("active", "flump_plus_two_monthly")).toEqual({
      people: 2,
      status: "active",
    });
    // A renewal that is late keeps both on while Stripe tries again, as it does for one.
    expect(await people("past_due", "flump_plus_two_monthly")).toEqual({
      people: 2,
      status: "active",
    });
    // The same when the late move is the first Flump hears of the subscription.
    await h.dataSource.query(`DELETE FROM "entitlement_grants" WHERE "provider_ref" = $1`, [
      nextSubId,
    ]);
    expect(await people("past_due", "flump_plus_two_monthly")).toEqual({
      people: 1,
      status: "active",
    });
    expect(await people("active", "flump_plus_two_monthly")).toEqual({
      people: 2,
      status: "active",
    });
  });

  describe("moving a store plan to another product", () => {
    it("takes a switch that ends sooner than the plan it replaces, but never a stale event", async () => {
      const auth = ["Bearer", randHex()].join(" ");
      process.env.REVENUECAT_WEBHOOK_AUTH = auth;
      process.env.REVENUECAT_ALLOW_SANDBOX = "true";
      const day = 86_400_000;
      const otx = tok("otx");
      const send = (event: Partial<RevenueCatEvent>) =>
        request(h.app.getHttpServer())
          .post("/webhooks/revenuecat")
          .set("Authorization", auth)
          .send({
            api_version: "1.0",
            event: {
              id: tok("rcevt"),
              type: "RENEWAL",
              app_user_id: USER_A,
              store: "APP_STORE",
              environment: "SANDBOX",
              original_transaction_id: otx,
              ...event,
            },
          })
          .expect(200);
      const stored = () =>
        h.dataSource.query(
          `SELECT "plan", "people", "status", "current_period_end" FROM "entitlement_grants" WHERE "provider_ref" = $1`,
          [otx],
        );
      const start = Date.now();
      const annualEnd = new Date(start + 365 * day);
      const monthEnd = new Date(start + 30 * day);
      await send({
        type: "INITIAL_PURCHASE",
        product_id: "flump_plus_annual",
        purchased_at_ms: start,
        expiration_at_ms: annualEnd.getTime(),
      });
      const annual = [
        { plan: "annual", people: 1, status: "active", current_period_end: annualEnd },
      ];
      expect(await stored()).toEqual(annual);

      // Bought before the annual plan was written, or with no purchase time: stale, so ignored.
      const two = { product_id: "flump_plus_two_monthly", expiration_at_ms: monthEnd.getTime() };
      await send({ ...two, purchased_at_ms: start - day });
      await send(two);
      expect(await stored()).toEqual(annual);

      // Bought after it: the plan for two replaces it, though its month ends sooner and Flump wrote
      // the row (an event about the old plan) after the purchase was made.
      const switchedAt = start + 1;
      await send({ ...two, purchased_at_ms: switchedAt });
      const forTwo = [
        { plan: "monthly", people: 2, status: "active", current_period_end: monthEnd },
      ];
      expect(await stored()).toEqual(forTwo);

      // Late events of the annual plan it replaced change nothing, though that year ends later.
      const old = {
        product_id: "flump_plus_annual",
        purchased_at_ms: start,
        expiration_at_ms: annualEnd.getTime(),
      };
      for (const event of [
        { type: "RENEWAL" },
        { type: "BILLING_ISSUE" },
        { type: "CANCELLATION", cancel_reason: "UNSUBSCRIBE" },
        { type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT" },
        { type: "EXPIRATION" },
      ]) {
        await send({ ...old, ...event });
        expect(await stored(), JSON.stringify(event)).toEqual(forTwo);
      }

      // And back: a later purchase of the plan for one, then a late event of the plan for two.
      const oneEnd = new Date(start + 20 * day);
      await send({
        product_id: "flump_plus_monthly",
        purchased_at_ms: switchedAt + 1,
        expiration_at_ms: oneEnd.getTime(),
      });
      await send({ ...two, purchased_at_ms: switchedAt });
      const forOne = { plan: "monthly", people: 1, current_period_end: oneEnd };
      expect(await stored()).toEqual([{ ...forOne, status: "active" }]);
      await send({
        type: "EXPIRATION",
        product_id: "flump_plus_monthly",
        purchased_at_ms: switchedAt + 1,
        expiration_at_ms: oneEnd.getTime(),
      });
      expect(await stored()).toEqual([{ ...forOne, status: "ended" }]);

      // The end of a plan whose purchase never arrived also closes the one it replaced: a late
      // event of that one brings nothing back.
      const year = { product_id: "flump_plus_two_annual", purchased_at_ms: switchedAt + 2 };
      const yearEnd = annualEnd.getTime();
      await send({ ...year, expiration_at_ms: yearEnd });
      await send({
        type: "EXPIRATION",
        product_id: "flump_plus_monthly",
        purchased_at_ms: switchedAt + 3,
        expiration_at_ms: monthEnd.getTime(),
      });
      await send({ ...year, type: "CANCELLATION", expiration_at_ms: yearEnd });
      expect(await stored()).toMatchObject([{ plan: "monthly", people: 1, status: "ended" }]);

      // A refund of an earlier payment leaves what was paid since. A refund of the plan held ends
      // it, and a plan bought before that refund but heard of after it still counts.
      const refund = { type: "CANCELLATION", cancel_reason: "CUSTOMER_SUPPORT" };
      const month = {
        product_id: "flump_plus_monthly",
        expiration_at_ms: monthEnd.getTime() + day,
      };
      await send({ ...month, purchased_at_ms: switchedAt + 4 });
      await send({ ...month, ...refund, purchased_at_ms: switchedAt + 3 });
      expect(await stored()).toMatchObject([{ status: "active" }]);
      await send({
        ...month,
        ...refund,
        purchased_at_ms: switchedAt + 4,
        event_timestamp_ms: start + day,
      });
      expect(await stored()).toMatchObject([{ status: "ended" }]);
      await send({ ...year, purchased_at_ms: switchedAt + 5, expiration_at_ms: yearEnd });
      expect(await stored()).toMatchObject([{ plan: "annual", people: 2, status: "active" }]);
      delete process.env.REVENUECAT_ALLOW_SANDBOX;
    });
  });

  describe("paywalls, rollout check order & free limits", () => {
    it("checks area rollout flag (404) before Plus paywall (403) on bankSync & connectAi routes", async () => {
      await setFeature("plus", "on");
      await setFeature("bankSync", "off");
      await setFeature("connectAi", "off");

      const bankOff = await h.call("post", "/bank-connections", h.tokens.a, {
        institutionId: "monzo",
      });
      expect(bankOff.status).toBe(404);
      expect(bankOff.body).toMatchObject({ code: "feature_disabled" });

      const mcpOff = await h.call("post", "/mcp-tokens", h.tokens.a, { name: "Claude" });
      expect(mcpOff.status).toBe(404);
      expect(mcpOff.body).toMatchObject({ code: "feature_disabled" });
    });

    it("enforces plus_required on bank connect/refresh, MCP token creation, /mcp, and /mcp/input", async () => {
      // With plus off (default), user B can mint a PAT
      const mintFree = await h.call("post", "/mcp-tokens", h.tokens.b, {
        name: "Claude",
        expiryDays: 30,
      });
      expect(mintFree.status).toBe(201);
      const { rawToken } = parseBody(CreateMcpTokenResponse, mintFree.body);

      // Seed a bank connection row directly for B
      const connRepo = h.dataSource.getRepository(BankConnection);
      const conn = await connRepo.save(
        connRepo.create({
          userId: USER_B,
          institutionId: "monzo",
          status: "connected",
        }),
      );

      await setFeature("plus", "on");

      // Free user blocked with 403 plus_required on connect, refresh, and create PAT
      const connectFree = await h.call("post", "/bank-connections", h.tokens.b, {
        institutionId: "monzo",
      });
      expect(connectFree.status).toBe(403);
      expect(connectFree.body).toMatchObject({ code: "plus_required" });

      const refreshFree = await h.call("post", `/bank-connections/${conn.id}/refresh`, h.tokens.b);
      expect(refreshFree.status).toBe(403);
      expect(refreshFree.body).toMatchObject({ code: "plus_required" });

      const patCreateFree = await h.call("post", "/mcp-tokens", h.tokens.b, {
        name: "Cursor",
        expiryDays: 30,
      });
      expect(patCreateFree.status).toBe(403);
      expect(patCreateFree.body).toMatchObject({ code: "plus_required" });

      // Existing PAT blocked with 403 plus_required on /mcp/input, and told so by /mcp
      const mcpInputFree = await request(h.app.getHttpServer())
        .get("/mcp/input")
        .set("Authorization", `Bearer ${rawToken}`);
      expect(mcpInputFree.status).toBe(403);
      expect(mcpInputFree.body).toMatchObject({ code: "plus_required" });

      const mcpRpcFree = await request(h.app.getHttpServer())
        .post("/mcp")
        .set("Accept", "application/json, text/event-stream")
        .set("Content-Type", "application/json")
        .set("Authorization", `Bearer ${rawToken}`)
        .send({
          jsonrpc: "2.0",
          id: 1,
          method: "initialize",
          params: {
            protocolVersion: "2025-03-26",
            capabilities: {},
            clientInfo: { name: "t", version: "1" },
          },
        });
      expect(mcpRpcFree.status).toBe(200);
      expect(mcpRpcFree.text).toContain("Flump Plus is needed to use Connect AI.");

      // Grant active Plus -> /mcp/input and mint PAT succeed
      await grantPlusRow(USER_B, { source: "manual", plan: "manual" });
      const mcpInputPlus = await request(h.app.getHttpServer())
        .get("/mcp/input")
        .set("Authorization", `Bearer ${rawToken}`);
      expect(mcpInputPlus.status).toBe(200);

      const patCreatePlus = await h.call("post", "/mcp-tokens", h.tokens.b, {
        name: "Cursor 2",
        expiryDays: 30,
      });
      expect(patCreatePlus.status).toBe(201);
    });

    it("enforces 3 issued invoices per London month and 20 tax receipts per UK tax year (replacing allowed)", async () => {
      await setFeature("plus", "on");

      // 3 invoices allowed, 4th returns 403 plan_limit_reached (invoices_per_month)
      for (let i = 0; i < 4; i++) {
        const wl = await h.call("post", "/work-logs", h.tokens.a, {
          date: "2026-06-10",
          description: `Work ${i + 1}`,
          hoursWorked: 2,
          hourlyRate: 100,
        });
        expect(wl.status).toBe(201);
        const inv = await h.call("post", "/invoices", h.tokens.a, {
          workLogEntryIds: [wl.body.entry.id],
          clientName: "Acme Ltd",
          issueDate: "2026-06-10",
        });
        expect(inv.status).toBe(201);
        const issue = await h.call("post", `/invoices/${inv.body.invoice.id}/issue`, h.tokens.a);
        if (i < 3) {
          expect(issue.status).toBe(200);
        } else {
          expect(issue.status).toBe(403);
          expect(issue.body).toMatchObject({
            code: "plan_limit_reached",
            limit: "invoices_per_month",
          });
        }
      }

      // 20 receipts allowed per UK tax year by attachment time, replacing record #1 allowed, 21st returns 403
      const todayIso = getUkCalendarDate(new Date());
      const pdfBytes = Buffer.from("%PDF-1.7\n1 0 obj\n<<>>\nendobj\n");
      let firstRecordId = "";
      for (let i = 0; i < 21; i++) {
        const rec = await h.call("post", "/tax-records", h.tokens.b, {
          type: "expense",
          source: "self-employed",
          category: "office_costs",
          name: `Tool ${i + 1}`,
          amount: 10 + i,
          frequency: "one-off",
          date: todayIso,
        });
        expect(rec.status).toBe(201);
        const recordId = String(rec.body.id);
        if (i === 0) {
          firstRecordId = recordId;
        }
        const up = await h.upload(
          `/tax-records/${recordId}/receipt`,
          h.tokens.b,
          pdfBytes,
          "application/pdf",
          `receipt-${i + 1}.pdf`,
        );
        if (i < 20) {
          expect(up.status).toBe(200);
        } else {
          expect(up.status).toBe(403);
          expect(up.body).toMatchObject({
            code: "plan_limit_reached",
            limit: "receipts_per_tax_year",
          });
        }
      }

      // Replacing existing receipt on record #1 still succeeds at 20/20
      const replaceExisting = await h.upload(
        `/tax-records/${firstRecordId}/receipt`,
        h.tokens.b,
        pdfBytes,
        "application/pdf",
        "replacement.pdf",
      );
      expect(replaceExisting.status).toBe(200);

      // A record dated in a different tax year (2023/24) still counts against the current tax year
      // when attached now, so attaching #21 is refused with 403 plan_limit_reached.
      const pastYearRec = await h.call("post", "/tax-records", h.tokens.b, {
        type: "expense",
        source: "self-employed",
        category: "office_costs",
        name: "Past year tool",
        amount: 42,
        frequency: "one-off",
        date: "2023-06-15",
      });
      expect(pastYearRec.status).toBe(201);
      const pastYearUp = await h.upload(
        `/tax-records/${String(pastYearRec.body.id)}/receipt`,
        h.tokens.b,
        pdfBytes,
        "application/pdf",
        "past-year.pdf",
      );
      expect(pastYearUp.status).toBe(403);
      expect(pastYearUp.body).toMatchObject({
        code: "plan_limit_reached",
        limit: "receipts_per_tax_year",
      });

      // If one of the 20 receipts was attached in a previous tax year, a new attachment now succeeds
      // even on a record dated in that earlier tax year.
      await h.dataSource.query(
        `UPDATE "tax_records" SET "receipt_attached_at" = '2024-01-15T12:00:00Z' WHERE "id" = $1`,
        [firstRecordId],
      );
      const freedSlotUp = await h.upload(
        `/tax-records/${String(pastYearRec.body.id)}/receipt`,
        h.tokens.b,
        pdfBytes,
        "application/pdf",
        "past-year-allowed.pdf",
      );
      expect(freedSlotUp.status).toBe(200);
    });
  });
});
