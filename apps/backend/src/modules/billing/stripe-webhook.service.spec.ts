import { randomBytes } from "node:crypto";
import { BadRequestException, Logger, ServiceUnavailableException } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { z } from "zod";
import type {
  BillingCharge,
  BillingStripeClient,
  BillingStripeEvent,
  BillingSubscription,
} from "../../billing/stripe.client";
import { caught } from "../../testing/caught";
import { TOMBSTONE_KEY_ENV_VAR, tombstoneSubjectHash } from "../privacy/tombstone-key";
import { StripeWebhookService } from "./stripe-webhook.service";

const randHex = () => randomBytes(6).toString("hex");
const idOf = (prefix: string) => [prefix, randHex()].join("_");

interface FakeGrant {
  userId: string;
  source: string;
  plan: string;
  providerRef: string;
  status: string;
  currentPeriodEnd: Date | null;
  endedReason: string | null;
}

interface RecordedAudit {
  userId?: string;
  action?: string;
  actorType?: string;
}

function makeFakeDb(
  options: { erasedUserIds?: Set<string>; customerUser?: Map<string, string> } = {},
) {
  const events = new Set<string>();
  const grants = new Map<string, FakeGrant>();
  const audits: Array<RecordedAudit> = [];
  const locksAcquired: Array<string> = [];
  const erasedUserIds = options.erasedUserIds ?? new Set<string>();
  const customerUser = options.customerUser ?? new Map<string, string>();
  const tombstoneKey = process.env[TOMBSTONE_KEY_ENV_VAR] ?? "t".repeat(32);
  const erasedHashes = new Set(
    [...erasedUserIds].map((u) => tombstoneSubjectHash(tombstoneKey, u)),
  );

  // Per-key async mutex simulating PostgreSQL transaction-scoped pg_advisory_xact_lock.
  const activeLocks = new Map<string, Promise<void>>();

  let failGrantWrite = false;
  const ds = new DataSource({ type: "postgres" });

  const makeManager = () => {
    const stagedEvents = new Set(events);
    const stagedGrants = new Map(grants);
    const stagedAudits: Array<RecordedAudit> = [];
    const heldLockReleases: Array<() => void> = [];

    const acquireAdvisoryLock = async (key: string) => {
      locksAcquired.push(key);
      while (activeLocks.has(key)) {
        await activeLocks.get(key);
      }
      let release!: () => void;
      const lockPromise = new Promise<void>((resolve) => {
        release = () => {
          activeLocks.delete(key);
          resolve();
        };
      });
      activeLocks.set(key, lockPromise);
      heldLockReleases.push(release);
    };

    const query = vi.fn(async (sql: string, params: Array<unknown> = []) => {
      if (sql.includes('INSERT INTO "billing_events"')) {
        const eventId = String(params[0]);
        if (events.has(eventId) || stagedEvents.has(eventId)) {
          return [];
        }
        stagedEvents.add(eventId);
        return [{ event_id: eventId }];
      }
      if (sql.includes('SELECT "user_id" FROM "billing_customers"')) {
        const uid = customerUser.get(String(params[0]));
        return uid ? [{ user_id: uid }] : [];
      }
      if (sql.includes("pg_advisory_xact_lock")) {
        const key = String(params[0]);
        if (sql.includes("hashtext($1)") && !key.startsWith("user_data:")) {
          await acquireAdvisoryLock(key);
        }
        return [];
      }
      if (sql.includes('INSERT INTO "entitlement_grants"') && sql.includes("'stripe', $2, $3")) {
        if (failGrantWrite) {
          throw new Error("db write failed");
        }
        const userId = String(params[0]);
        const plan = String(params[1]);
        const providerRef = String(params[2]);
        const status = String(params[3]);
        const currentPeriodEnd = params[4] instanceof Date ? params[4] : null;
        const endedReason = typeof params[5] === "string" ? params[5] : null;
        stagedGrants.set(`stripe:${providerRef}`, {
          userId,
          source: "stripe",
          plan,
          providerRef,
          status,
          currentPeriodEnd,
          endedReason,
        });
        return [];
      }
      if (sql.includes('INSERT INTO "entitlement_grants"') && sql.includes("'lifetime'")) {
        if (failGrantWrite) {
          throw new Error("db write failed");
        }
        const userId = String(params[0]);
        const providerRef = String(params[1]);
        stagedGrants.set(`stripe:${providerRef}`, {
          userId,
          source: "stripe",
          plan: "lifetime",
          providerRef,
          status: "active",
          currentPeriodEnd: null,
          endedReason: null,
        });
        return [];
      }
      if (sql.includes('UPDATE "entitlement_grants"')) {
        const userId = String(params[0]);
        const providerRef = String(params[1]);
        const g = grants.get(`stripe:${providerRef}`) ?? stagedGrants.get(`stripe:${providerRef}`);
        if (g?.userId === userId && g.plan === "lifetime") {
          stagedGrants.set(`stripe:${providerRef}`, {
            ...g,
            status: "ended",
            endedReason: "refunded",
          });
        }
        return [];
      }
      return [];
    });

    const getRepository = (entity: { name: string }) => {
      if (entity.name === "AccountDeletionTombstone") {
        return {
          exists: async ({ where }: { where: { subjectHash: string } }) =>
            erasedHashes.has(where.subjectHash),
        };
      }
      if (entity.name === "AuditEvent") {
        return {
          insert: async (row: RecordedAudit) => {
            stagedAudits.push(row);
          },
        };
      }
      return {};
    };

    const em = ds.createEntityManager();
    Reflect.set(em, "query", query);
    Reflect.set(em, "getRepository", getRepository);

    return {
      manager: em,
      commit: () => {
        for (const e of stagedEvents) {
          events.add(e);
        }
        for (const [k, v] of stagedGrants) {
          grants.set(k, v);
        }
        audits.push(...stagedAudits);
      },
      releaseLocks: () => {
        for (const rel of heldLockReleases) {
          rel();
        }
      },
    };
  };

  Reflect.set(
    ds,
    "query",
    vi.fn(async (sql: string, params: Array<unknown> = []) => {
      if (sql.includes('FROM "billing_events"')) {
        return events.has(String(params[0])) ? [{ found: 1 }] : [];
      }
      return [];
    }),
  );

  async function runTransaction<T>(cb: (m: EntityManager) => Promise<T>): Promise<T> {
    const tx = makeManager();
    try {
      const out = await cb(tx.manager);
      tx.commit();
      return out;
    } finally {
      tx.releaseLocks();
    }
  }
  Reflect.set(ds, "transaction", vi.fn(runTransaction));

  return {
    dataSource: ds,
    events,
    grants,
    audits,
    locksAcquired,
    setFailGrantWrite: (v: boolean) => {
      failGrantWrite = v;
    },
  };
}

function makeStripeStub(overrides: Partial<BillingStripeClient> = {}): BillingStripeClient {
  return {
    createCustomer: vi.fn(),
    findPriceByLookupKey: vi.fn(),
    createCheckoutSession: vi.fn(),
    createPortalSession: vi.fn(),
    verifyWebhookEvent: vi.fn(),
    retrieveCheckoutSession: vi.fn(),
    retrieveSubscription: vi.fn(),
    retrieveInvoice: vi.fn(),
    retrieveCharge: vi.fn(),
    retrieveDispute: vi.fn(),
    retrieveEarlyFraudWarning: vi.fn(),
    listCustomerSubscriptions: vi.fn(),
    cancelSubscription: vi.fn(),
    deleteCustomer: vi.fn(),
    ...overrides,
  };
}

describe("StripeWebhookService", () => {
  beforeEach(() => {
    vi.stubEnv("STRIPE_SECRET_KEY", idOf("rk_test"));
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", idOf("whsec"));
    vi.stubEnv("STRIPE_PORTAL_CONFIG_ID", idOf("bpc"));
    vi.stubEnv(TOMBSTONE_KEY_ENV_VAR, "t".repeat(32));
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("returns 503 billing_unavailable when Stripe is not configured", async () => {
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", "");
    const db = makeFakeDb();
    const service = new StripeWebhookService(db.dataSource, null);
    const err = await caught(
      service.handleWebhook(Buffer.from("{}"), "t=1,v1=abc"),
      ServiceUnavailableException,
    );
    expect(err.getResponse()).toMatchObject({ code: "billing_unavailable" });
  });

  it("returns 400 and writes nothing on missing or invalid signature", async () => {
    const db = makeFakeDb();
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => {
        throw new Error("bad sig");
      }),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    await caught(service.handleWebhook(Buffer.from("{}"), undefined), BadRequestException);
    await caught(service.handleWebhook("not-a-buffer", "t=1,v1=bad"), BadRequestException);
    await caught(service.handleWebhook(Buffer.from("{}"), "t=1,v1=bad"), BadRequestException);
    expect(db.events.size).toBe(0);
    expect(db.grants.size).toBe(0);
  });

  it("rolls back billing_events on DB failure so a Stripe retry reprocesses, then treats duplicates as 200 no-ops", async () => {
    const custId = idOf("cus");
    const subId = idOf("sub");
    const evtId = idOf("evt");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const periodEnd = 1_800_000_000;
    const sub: BillingSubscription = {
      id: subId,
      customer: custId,
      status: "active",
      metadata: { plan: "monthly" },
      items: {
        data: [{ current_period_end: periodEnd, price: { lookup_key: "flump_plus_monthly" } }],
      },
    };

    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn((): BillingStripeEvent => ({
        id: evtId,
        type: "customer.subscription.created",
        data: { object: { id: subId } },
      })),
      retrieveSubscription: vi.fn(async () => sub),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // 1. Simulate DB failure during grant write -> throws and rolls back billing_events
    db.setFailGrantWrite(true);
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).rejects.toThrow(
      "db write failed",
    );
    expect(db.events.has(evtId)).toBe(false);
    expect(db.grants.size).toBe(0);

    // 2. Stripe retries -> succeeds and commits both event and grant
    db.setFailGrantWrite(false);
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.events.has(evtId)).toBe(true);
    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({
      userId: "user_1",
      plan: "monthly",
      status: "active",
      currentPeriodEnd: new Date(periodEnd * 1000),
    });

    // 3. Duplicate delivery -> answers 200 without re-fetching from Stripe
    vi.mocked(stripe.retrieveSubscription).mockClear();
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(stripe.retrieveSubscription).not.toHaveBeenCalled();
  });

  it("ignores stale out-of-order event payload by re-fetching authoritative state from Stripe inside lock", async () => {
    const custId = idOf("cus");
    const subId = idOf("sub");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });

    const authoritativeSub: BillingSubscription = {
      id: subId,
      customer: custId,
      status: "canceled",
      metadata: { plan: "annual" },
      items: {
        data: [{ current_period_end: 1_800_000_000, price: { lookup_key: "flump_plus_annual" } }],
      },
    };

    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn((): BillingStripeEvent => ({
        id: idOf("evt"),
        type: "customer.subscription.created",
        data: { object: { id: subId, status: "active" } },
      })),
      retrieveSubscription: vi.fn(async () => authoritativeSub),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.locksAcquired).toContain(`stripe_grant:${subId}`);
    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({
      plan: "annual",
      status: "ended",
      endedReason: "canceled",
    });
  });

  it("serializes concurrent subscription.updated and subscription.deleted per provider_ref and re-fetches inside the lock", async () => {
    const custId = idOf("cus");
    const subId = idOf("sub");
    const evtUpdated = idOf("evt_upd");
    const evtDeleted = idOf("evt_del");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const trace: Array<string> = [];

    let releaseFirstFetch!: () => void;
    const firstFetchGate = new Promise<void>((resolve) => {
      releaseFirstFetch = resolve;
    });
    let fetchCount = 0;

    const eventSchema = z.object({
      id: z.string(),
      type: z.string(),
      data: z.object({ object: z.object({ id: z.unknown().optional() }).optional() }).optional(),
    });
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn((rawBody: Buffer) =>
        eventSchema.parse(JSON.parse(rawBody.toString("utf8"))),
      ),
      retrieveSubscription: vi.fn(async () => {
        fetchCount += 1;
        const callNo = fetchCount;
        trace.push(`fetch_start:${callNo}:locks=${db.locksAcquired.length}`);
        if (callNo === 1) {
          await firstFetchGate;
        }
        trace.push(`fetch_end:${callNo}`);
        // Once the subscription is deleted on Stripe, all subsequent authoritative fetches see canceled.
        return {
          id: subId,
          customer: custId,
          status: callNo === 1 ? "active" : "canceled",
          items: {
            data: [
              { current_period_end: 1_900_000_000, price: { lookup_key: "flump_plus_monthly" } },
            ],
          },
        };
      }),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // Deliver subscription.updated (blocks inside its lock during slow Stripe fetch)
    const pUpdated = service.handleWebhook(
      Buffer.from(
        JSON.stringify({
          id: evtUpdated,
          type: "customer.subscription.updated",
          data: { object: { id: subId } },
        }),
      ),
      "sig",
    );
    // Wait until the first fetch has actually started (which proves the lock was acquired first)
    await vi.waitFor(() => expect(fetchCount).toBe(1));

    // Now deliver subscription.deleted while subscription.updated holds the advisory lock
    const pDeleted = service.handleWebhook(
      Buffer.from(
        JSON.stringify({
          id: evtDeleted,
          type: "customer.subscription.deleted",
          data: { object: { id: subId } },
        }),
      ),
      "sig",
    );
    // Let subscription.deleted attempt to acquire the lock, verify it cannot fetch until updated releases
    await Promise.resolve();
    await Promise.resolve();
    expect(fetchCount).toBe(1);

    releaseFirstFetch();
    await Promise.all([pUpdated, pDeleted]);

    expect(trace).toEqual([
      "fetch_start:1:locks=1",
      "fetch_end:1",
      "fetch_start:2:locks=2",
      "fetch_end:2",
    ]);
    expect(db.locksAcquired).toEqual([`stripe_grant:${subId}`, `stripe_grant:${subId}`]);
    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({
      status: "ended",
      endedReason: "canceled",
    });
  });

  it("throws and rolls back billing_events when a subscription has no current_period_end", async () => {
    const custId = idOf("cus");
    const subId = idOf("sub");
    const evtId = idOf("evt");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const errorSpy = vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn((): BillingStripeEvent => ({
        id: evtId,
        type: "customer.subscription.updated",
        data: { object: { id: subId } },
      })),
      retrieveSubscription: vi.fn(async () => ({
        id: subId,
        customer: custId,
        status: "active",
        metadata: {},
        items: { data: [{ price: { lookup_key: "flump_plus_monthly" } }] },
      })),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).rejects.toThrow(
      "current_period_end",
    );
    expect(db.events.has(evtId)).toBe(false);
    expect(db.grants.size).toBe(0);
    expect(errorSpy).toHaveBeenCalledWith(
      expect.stringContaining("stripe_webhook_missing_period_end"),
    );
  });

  it("ignores subscriptions and paid checkouts without an approved Flump Plus lookup_key and derives plan from lookup_key only", async () => {
    const custId = idOf("cus");
    const subBadId = idOf("sub_bad");
    const subGoodId = idOf("sub_good");
    const piBadId = idOf("pi_bad");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
      retrieveSubscription: vi.fn(async (id: string): Promise<BillingSubscription> => {
        if (id === subBadId) {
          return {
            id,
            customer: custId,
            status: "active",
            // Has metadata.plan and recurring.interval, but unrecognized lookup_key
            metadata: { plan: "annual" },
            items: {
              data: [
                {
                  current_period_end: 1_900_000_000,
                  price: { lookup_key: "other_product_annual", recurring: { interval: "year" } },
                },
              ],
            },
          };
        }
        return {
          id,
          customer: custId,
          status: "active",
          // Conflicting metadata says monthly, but lookup_key says annual -> annual wins
          metadata: { plan: "monthly" },
          items: {
            data: [
              {
                current_period_end: 1_900_000_000,
                price: { lookup_key: "flump_plus_annual", recurring: { interval: "month" } },
              },
            ],
          },
        };
      }),
      retrieveCheckoutSession: vi.fn(async () => ({
        id: idOf("cs"),
        mode: "payment",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: piBadId,
        client_reference_id: "user_1",
        metadata: { user_id: "user_1", plan: "lifetime" },
        line_items: { data: [{ price: { lookup_key: "some_other_oneoff" } }] },
      })),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // 1. Unrecognized subscription lookup_key -> logged and ignored
    nextEvent = {
      id: idOf("evt"),
      type: "customer.subscription.created",
      data: { object: { id: subBadId } },
    };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.grants.has(`stripe:${subBadId}`)).toBe(false);

    // 2. Unrecognized payment checkout lookup_key -> logged and ignored (even with metadata.plan=lifetime)
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: idOf("cs") } },
    };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.grants.has(`stripe:${piBadId}`)).toBe(false);
    expect(warnSpy).toHaveBeenCalledWith(
      expect.stringContaining("stripe_webhook_ignored_unrecognized_price"),
    );

    // 3. Valid lookup_key overrides conflicting metadata.plan
    nextEvent = {
      id: idOf("evt"),
      type: "customer.subscription.created",
      data: { object: { id: subGoodId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${subGoodId}`)).toMatchObject({
      plan: "annual",
      status: "active",
    });
  });

  it("handles lifetime checkout, full refund, partial refund, subscription refund, dispute, fraud warning, and unknown events", async () => {
    const custId = idOf("cus");
    const piLifetime = idOf("pi");
    const piSub = idOf("pi");
    const chLifetime = idOf("ch");
    const chSub = idOf("ch");
    const subId = idOf("sub");
    const invId = idOf("in");
    const dpId = idOf("dp");
    const efwId = idOf("issfr");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const logSpy = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
      retrieveCheckoutSession: vi.fn(async () => ({
        id: idOf("cs"),
        mode: "payment",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: piLifetime,
        client_reference_id: "user_1",
        metadata: { user_id: "user_1", plan: "lifetime" },
        line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
      })),
      retrieveInvoice: vi.fn(async () => ({
        id: invId,
        customer: custId,
        parent: { subscription_details: { subscription: subId } },
        metadata: {},
      })),
      retrieveSubscription: vi.fn(async () => ({
        id: subId,
        customer: custId,
        status: "past_due",
        metadata: { plan: "monthly" },
        items: {
          data: [
            { current_period_end: 1_900_000_000, price: { lookup_key: "flump_plus_monthly" } },
          ],
        },
      })),
      retrieveCharge: vi.fn(async (id: string): Promise<BillingCharge> => {
        if (id === chLifetime) {
          return {
            id,
            customer: custId,
            payment_intent: piLifetime,
            refunded: true,
            metadata: {},
          };
        }
        return {
          id,
          customer: custId,
          payment_intent: piSub,
          refunded: true,
          metadata: {},
        };
      }),
      retrieveDispute: vi.fn(async () => ({
        id: dpId,
        status: "needs_response",
        charge: chLifetime,
        metadata: {},
      })),
      retrieveEarlyFraudWarning: vi.fn(async () => ({
        id: efwId,
        fraud_type: "made_with_stolen_card",
        charge: chLifetime,
      })),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // 1. Lifetime checkout completed
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: idOf("cs") } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.locksAcquired).toContain(`stripe_grant:${piLifetime}`);
    expect(db.grants.get(`stripe:${piLifetime}`)).toMatchObject({
      plan: "lifetime",
      status: "active",
      currentPeriodEnd: null,
    });

    // 2. Invoice payment failed -> re-syncs subscription (past_due keeps active)
    nextEvent = {
      id: idOf("evt"),
      type: "invoice.payment_failed",
      data: { object: { id: invId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({
      plan: "monthly",
      status: "active",
    });

    // 3. Subscription charge refunded -> does NOT touch subscription grant
    nextEvent = {
      id: idOf("evt"),
      type: "charge.refunded",
      data: { object: { id: chSub } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${subId}`)?.status).toBe("active");

    // 4. Partial lifetime refund (refunded: false) -> keeps lifetime grant active;
    //    then full lifetime refund (refunded: true) -> ends lifetime grant
    let lifetimeRefunded = false;
    vi.mocked(stripe.retrieveCharge).mockImplementation(
      async (id: string): Promise<BillingCharge> => {
        if (id === chLifetime) {
          return {
            id,
            customer: custId,
            payment_intent: piLifetime,
            refunded: lifetimeRefunded,
            metadata: {},
          };
        }
        return {
          id,
          customer: custId,
          payment_intent: piSub,
          refunded: true,
          metadata: {},
        };
      },
    );
    nextEvent = {
      id: idOf("evt"),
      type: "charge.refunded",
      data: { object: { id: chLifetime } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piLifetime}`)?.status).toBe("active");

    lifetimeRefunded = true;
    nextEvent = {
      id: idOf("evt"),
      type: "charge.refunded",
      data: { object: { id: chLifetime } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piLifetime}`)).toMatchObject({
      status: "ended",
      endedReason: "refunded",
    });

    // 5. Dispute and early fraud warning -> structured log + audit event, no grant change
    nextEvent = {
      id: idOf("evt"),
      type: "charge.dispute.created",
      data: { object: { id: dpId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    nextEvent = {
      id: idOf("evt"),
      type: "radar.early_fraud_warning.created",
      data: { object: { id: efwId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.audits).toHaveLength(2);
    expect(db.audits.map((a) => a.action)).toEqual([
      "billing.dispute_created",
      "billing.early_fraud_warning_created",
    ]);

    // 6. Unknown event type -> 200, recorded, ignored
    const unknownId = idOf("evt");
    nextEvent = {
      id: unknownId,
      type: "customer.updated",
      data: { object: { id: custId } },
    };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.events.has(unknownId)).toBe(true);

    const allLogs = [...logSpy.mock.calls, ...warnSpy.mock.calls].flat().join("\n");
    expect(allLogs).not.toContain("4242");
    expect(allLogs).not.toContain("@");
    expect(allLogs).not.toContain("user_1");
  });

  it("refuses to write grants for an erased user even when Stripe sends a delayed webhook", async () => {
    const custId = idOf("cus");
    const subId = idOf("sub");
    const db = makeFakeDb({ erasedUserIds: new Set(["user_erased"]) });
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn((): BillingStripeEvent => ({
        id: idOf("evt"),
        type: "customer.subscription.created",
        data: { object: { id: subId } },
      })),
      retrieveSubscription: vi.fn(async () => ({
        id: subId,
        customer: custId,
        status: "active",
        metadata: { user_id: "user_erased", plan: "monthly" },
        items: {
          data: [
            { current_period_end: 1_900_000_000, price: { lookup_key: "flump_plus_monthly" } },
          ],
        },
      })),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.grants.size).toBe(0);
    expect(db.audits).toHaveLength(0);
  });

  it("handles subscription checkout, async payment, unconfigured stripe, bad object ids, unmatched user, and audit details", async () => {
    const custId = idOf("cus");
    const subId = idOf("sub");
    const csId = idOf("cs");
    const piId = idOf("pi");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
      retrieveCheckoutSession: vi.fn(async () => ({
        id: csId,
        mode: "subscription",
        payment_status: "paid",
        customer: { id: custId },
        subscription: { id: subId },
        payment_intent: null,
        client_reference_id: null,
        metadata: { user_id: "user_1" },
      })),
      retrieveSubscription: vi.fn(async () => ({
        id: subId,
        customer: { id: custId },
        status: "active",
        items: {
          data: [{ current_period_end: 1_900_000_000, price: { lookup_key: "flump_plus_annual" } }],
        },
      })),
      retrieveInvoice: vi.fn(async () => ({
        id: idOf("in"),
        customer: custId,
        parent: { subscription_details: { subscription: null } },
      })),
      retrieveCharge: vi.fn(async () => ({
        id: idOf("ch"),
        customer: custId,
        payment_intent: null,
        refunded: true,
      })),
      retrieveDispute: vi.fn(async () => ({
        id: "dp_obj",
        status: "lost",
        charge: { id: "ch_obj", customer: { id: custId }, payment_intent: piId, refunded: false },
        metadata: { user_id: "user_1" },
      })),
      retrieveEarlyFraudWarning: vi.fn(async () => ({
        id: "efw_obj",
        fraud_type: "other",
        charge: { id: "ch_obj2", customer: null, payment_intent: null, refunded: false },
      })),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // Unconfigured webhook secret or secret key -> 503
    vi.stubEnv("STRIPE_SECRET_KEY", "");
    await caught(service.handleWebhook(Buffer.from("{}"), "sig"), ServiceUnavailableException);
    vi.stubEnv("STRIPE_SECRET_KEY", idOf("rk_test"));

    // Event without object.id -> 200 no-op
    nextEvent = { id: idOf("evt"), type: "customer.subscription.updated", data: {} };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });

    // Subscription checkout session completed -> syncs subscription grant
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({ plan: "annual", status: "active" });

    // Invoice without subscription id -> no-op
    nextEvent = { id: idOf("evt"), type: "invoice.paid", data: { object: { id: idOf("in") } } };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });

    // Charge refunded without payment_intent -> no-op
    nextEvent = { id: idOf("evt"), type: "charge.refunded", data: { object: { id: idOf("ch") } } };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });

    // Dispute with embedded charge object records audit metadata
    nextEvent = {
      id: idOf("evt"),
      type: "charge.dispute.created",
      data: { object: { id: "dp_obj" } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.audits.at(-1)).toMatchObject({
      userId: "user_1",
      action: "billing.dispute_created",
      actorType: "system",
      metadata: expect.objectContaining({ providerRef: "dp_obj", status: "lost" }),
    });

    // Early fraud warning with no customer or metadata user -> unmatched warning logged, no audit
    nextEvent = {
      id: idOf("evt"),
      type: "radar.early_fraud_warning.created",
      data: { object: { id: "efw_obj" } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("stripe_webhook_unmatched"));

    // Unpaid payment checkout -> no-op
    vi.mocked(stripe.retrieveCheckoutSession).mockResolvedValueOnce({
      id: csId,
      mode: "payment",
      payment_status: "unpaid",
      customer: custId,
      subscription: null,
      payment_intent: piId,
      client_reference_id: null,
      metadata: { user_id: "user_1" },
      line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
    });
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.async_payment_succeeded",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.has(`stripe:${piId}`)).toBe(false);

    // Checkout session in subscription mode with missing subscription id -> no-op
    vi.mocked(stripe.retrieveCheckoutSession).mockResolvedValueOnce({
      id: csId,
      mode: "subscription",
      payment_status: "paid",
      customer: custId,
      subscription: null,
      payment_intent: null,
      client_reference_id: null,
      metadata: null,
    });
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");

    // Checkout session in payment mode with missing payment_intent -> no-op
    vi.mocked(stripe.retrieveCheckoutSession).mockResolvedValueOnce({
      id: csId,
      mode: "payment",
      payment_status: "paid",
      customer: custId,
      subscription: null,
      payment_intent: null,
      client_reference_id: null,
      metadata: null,
    });
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");

    // Lifetime checkout with multiple line items (second item matches) and fallback metadata user
    const lifetimeSession = {
      id: csId,
      mode: "payment",
      payment_status: "paid",
      customer: null,
      subscription: null,
      payment_intent: piId,
      client_reference_id: null,
      metadata: { user_id: " user_meta " },
      line_items: {
        data: [
          { price: { lookup_key: "unrelated_item" } },
          { price: { lookup_key: "flump_plus_lifetime" } },
        ],
      },
    };
    vi.mocked(stripe.retrieveCheckoutSession)
      .mockResolvedValueOnce(lifetimeSession)
      .mockResolvedValueOnce(lifetimeSession);
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piId}`)).toMatchObject({
      userId: "user_meta",
      plan: "lifetime",
      status: "active",
    });

    // Subscription with multiple items where second item matches, and metadata fallback user
    vi.mocked(stripe.retrieveSubscription).mockResolvedValueOnce({
      id: "sub_multi",
      customer: "cus_unknown",
      status: "active",
      metadata: { user_id: " user_sub_meta " },
      items: {
        data: [
          { current_period_end: 1_900_000_000, price: { lookup_key: "addon" } },
          { current_period_end: 1_900_000_000, price: { lookup_key: "flump_plus_monthly" } },
        ],
      },
    });
    nextEvent = {
      id: idOf("evt"),
      type: "customer.subscription.created",
      data: { object: { id: "sub_multi" } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get("stripe:sub_multi")).toMatchObject({
      userId: "user_sub_meta",
      plan: "monthly",
      status: "active",
    });

    // Missing/empty signature header or invalid body throws 400 validation_failed
    const badHeaderErr = await caught(
      service.handleWebhook(Buffer.from("{}"), "   "),
      BadRequestException,
    );
    expect(badHeaderErr.getResponse()).toEqual({
      code: "validation_failed",
      message: "Invalid webhook signature.",
    });

    // Empty billing_events insert (concurrent duplicate tx) stops before applyTarget
    vi.mocked(stripe.retrieveSubscription).mockClear();
    const evtDup = idOf("evt");
    db.events.add(evtDup);
    // Bypass fast-path SELECT once so the ON CONFLICT DO NOTHING branch inside tx is exercised
    vi.mocked(db.dataSource.query).mockResolvedValueOnce([]);
    nextEvent = {
      id: evtDup,
      type: "customer.subscription.updated",
      data: { object: { id: "sub_dup" } },
    };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(stripe.retrieveSubscription).not.toHaveBeenCalled();

    // Dispute with empty string charge ref -> unmatched user, no audit added
    const auditsBefore = db.audits.length;
    vi.mocked(stripe.retrieveDispute).mockResolvedValueOnce({
      id: "dp_empty",
      status: "lost",
      charge: "",
      metadata: { user_id: "   " },
    });
    nextEvent = {
      id: idOf("evt"),
      type: "charge.dispute.created",
      data: { object: { id: "dp_empty" } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.audits).toHaveLength(auditsBefore);
  });
});
