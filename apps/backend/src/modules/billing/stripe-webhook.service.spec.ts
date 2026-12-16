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
  metadata?: {
    providerEventId?: unknown;
    providerRef?: unknown;
    status?: unknown;
    reason?: unknown;
  };
}

/** Mirrors the upsert guard: a grant ended by a refund or a lost chargeback is never reactivated. */
function blockedByReactivationGuard(sql: string, existing: FakeGrant): boolean {
  return (
    sql.includes(
      `COALESCE("entitlement_grants"."ended_reason", '') NOT IN ('refunded', 'dispute_lost')`,
    ) &&
    (existing.endedReason === "refunded" || existing.endedReason === "dispute_lost")
  );
}

function makeFakeDb(
  options: {
    erasedUserIds?: Set<string>;
    customerUser?: Map<string, string>;
    onLock?: (key: string) => void;
  } = {},
) {
  const events = new Set<string>();
  const grants = new Map<string, FakeGrant>();
  const grantUpdates: Array<Array<unknown>> = [];
  const audits: Array<RecordedAudit> = [];
  const locksAcquired: Array<string> = [];
  const userLocksAcquired: Array<string> = [];
  const customerLookups: Array<string> = [];
  const fenceTrace: Array<string> = [];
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
      options.onLock?.(key);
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
        customerLookups.push(String(params[0]));
        const uid = customerUser.get(String(params[0]));
        return uid ? [{ user_id: uid }] : [];
      }
      if (sql.includes("pg_advisory_xact_lock_shared")) {
        const key = String(params[0]);
        userLocksAcquired.push(key);
        fenceTrace.push(`user_lock:${key}`);
        return [];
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
        const existingGrant =
          stagedGrants.get(`stripe:${providerRef}`) ?? grants.get(`stripe:${providerRef}`);
        if (existingGrant && blockedByReactivationGuard(sql, existingGrant)) {
          return [];
        }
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
        const key = `stripe:${providerRef}`;
        const existingGrant = stagedGrants.get(key) ?? grants.get(key);
        if (existingGrant) {
          if (existingGrant.userId !== userId) {
            return [];
          }
          if (blockedByReactivationGuard(sql, existingGrant)) {
            return [];
          }
        }
        stagedGrants.set(key, {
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
        grantUpdates.push(params);
        const userId = String(params[0]);
        const providerRef = String(params[1]);
        const g = stagedGrants.get(`stripe:${providerRef}`) ?? grants.get(`stripe:${providerRef}`);
        if (sql.includes("'dispute_lost'")) {
          if (g?.userId === userId) {
            stagedGrants.set(`stripe:${providerRef}`, {
              ...g,
              status: "ended",
              endedReason: "dispute_lost",
            });
          }
          return [];
        }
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
          exists: async ({ where }: { where: { subjectHash: string } }) => {
            fenceTrace.push(`tombstone_check:${where.subjectHash}`);
            return erasedHashes.has(where.subjectHash);
          },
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
    grantUpdates,
    audits,
    locksAcquired,
    userLocksAcquired,
    customerLookups,
    fenceTrace,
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
    listPaymentIntentCharges: vi.fn(async () => []),
    retrieveDispute: vi.fn(),
    findPaymentIntentInvoiceId: vi.fn(async () => null),
    listChargeDisputes: vi.fn(async () => []),
    retrieveEarlyFraudWarning: vi.fn(),
    listCustomerSubscriptions: vi.fn(),
    cancelSubscription: vi.fn(),
    deleteCustomer: vi.fn(),
    ...overrides,
  };
}

const setUpDisputeClosed = (opts: {
  invoiceId: string | null;
  subId: string | null;
  subStatus?: string;
}) => {
  const custId = idOf("cus");
  const piId = idOf("pi");
  const chId = idOf("ch");
  const dpId = idOf("dp");
  const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
  const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  let disputeStatus = "lost";
  let subStatus = opts.subStatus ?? "active";
  let nextEvent!: BillingStripeEvent;
  const stripe = makeStripeStub({
    verifyWebhookEvent: vi.fn(() => nextEvent),
    retrieveDispute: vi.fn(async (id: string) => {
      return { id, charge: chId, status: disputeStatus, metadata: {} };
    }),
    retrieveCharge: vi.fn(async (id: string) => ({
      id,
      customer: custId,
      payment_intent: piId,
      refunded: false,
      disputed: true,
      metadata: {},
    })),
    findPaymentIntentInvoiceId: vi.fn(async () => opts.invoiceId),
    retrieveInvoice: vi.fn(async (id: string) => ({
      id,
      customer: custId,
      metadata: {},
      parent: { subscription_details: { subscription: opts.subId } },
    })),
    retrieveSubscription: vi.fn(async (id: string) => ({
      id,
      customer: custId,
      status: subStatus,
      metadata: {},
      items: {
        data: [{ current_period_end: 1_900_000_000, price: { lookup_key: "flump_plus_monthly" } }],
      },
    })),
    cancelSubscription: vi.fn(async () => {
      subStatus = "canceled";
    }),
  });
  const service = new StripeWebhookService(db.dataSource, stripe);
  const send = async (type: string, objectId: string, eventId = idOf("evt")) => {
    nextEvent = { id: eventId, type, data: { object: { id: objectId } } };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    return eventId;
  };
  return {
    custId,
    piId,
    dpId,
    db,
    stripe,
    service,
    send,
    warnSpy,
    setDisputeStatus: (s: string) => {
      disputeStatus = s;
    },
    seedGrant: (grant: FakeGrant) => db.grants.set(`stripe:${grant.providerRef}`, grant),
  };
};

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

  it("returns 503 billing_unavailable when Stripe is missing or webhook secret is blank/unset", async () => {
    // A blank value, built at run time like every sample secret (AGENTS.md section 15).
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", " ".repeat(3));
    const db = makeFakeDb();
    const service = new StripeWebhookService(db.dataSource, null);
    const err = await caught(
      service.handleWebhook(Buffer.from("{}"), "t=1,v1=abc"),
      ServiceUnavailableException,
    );
    expect(err.getResponse()).toMatchObject({ code: "billing_unavailable" });

    delete process.env.STRIPE_WEBHOOK_SECRET;
    const stripe = makeStripeStub();
    const noSecretService = new StripeWebhookService(db.dataSource, stripe);
    await caught(
      noSecretService.handleWebhook(Buffer.from("{}"), "t=1,v1=abc"),
      ServiceUnavailableException,
    );
    expect(stripe.verifyWebhookEvent).not.toHaveBeenCalled();
  });

  it("returns 400 and writes nothing on missing or invalid signature, and trims webhook secret", async () => {
    const db = makeFakeDb();
    const verify = vi.fn(() => {
      throw new Error("bad sig");
    });
    const stripe = makeStripeStub({ verifyWebhookEvent: verify });
    const service = new StripeWebhookService(db.dataSource, stripe);

    const undefErr = await caught(
      service.handleWebhook(Buffer.from("{}"), undefined),
      BadRequestException,
    );
    expect(undefErr.getResponse()).toEqual({
      code: "validation_failed",
      message: "Invalid webhook signature.",
    });
    await caught(service.handleWebhook(Buffer.from("{}"), ["t=1,v1=bad"]), BadRequestException);
    await caught(service.handleWebhook("not-a-buffer", "t=1,v1=bad"), BadRequestException);
    expect(verify).not.toHaveBeenCalled();

    const signingKey = idOf("whsec");
    vi.stubEnv("STRIPE_WEBHOOK_SECRET", `  ${signingKey}  `);
    const badSigErr = await caught(
      service.handleWebhook(Buffer.from("{}"), "t=1,v1=bad"),
      BadRequestException,
    );
    expect(badSigErr.getResponse()).toEqual({
      code: "validation_failed",
      message: "Invalid webhook signature.",
    });
    expect(verify).toHaveBeenCalledWith(Buffer.from("{}"), "t=1,v1=bad", signingKey);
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

    // 3. Duplicate delivery -> answers 200 without re-fetching from Stripe or opening transaction
    vi.mocked(stripe.retrieveSubscription).mockClear();
    vi.mocked(db.dataSource.transaction).mockClear();
    vi.mocked(db.dataSource.query).mockClear();
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.dataSource.query).toHaveBeenCalledWith(
      expect.stringContaining('FROM "billing_events"'),
      [evtId],
    );
    expect(db.dataSource.transaction).not.toHaveBeenCalled();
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
      `Stripe subscription ${subId} is missing current_period_end`,
    );
    expect(db.events.has(evtId)).toBe(false);
    expect(db.grants.size).toBe(0);
    expect(errorSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: "stripe_webhook_missing_period_end",
        eventId: evtId,
        type: "customer.subscription.updated",
        providerRef: subId,
        plan: "monthly",
      }),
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
    const subEventId = idOf("evt");
    nextEvent = {
      id: subEventId,
      type: "customer.subscription.created",
      data: { object: { id: subBadId } },
    };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.grants.has(`stripe:${subBadId}`)).toBe(false);

    // 2. Unrecognized payment checkout lookup_key -> logged and ignored (even with metadata.plan=lifetime)
    const checkoutEventId = idOf("evt");
    nextEvent = {
      id: checkoutEventId,
      type: "checkout.session.completed",
      data: { object: { id: idOf("cs") } },
    };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.grants.has(`stripe:${piBadId}`)).toBe(false);
    // One exact line per ignored event: the subscription id, then the lifetime payment intent.
    expect(warnSpy.mock.calls).toEqual([
      [
        JSON.stringify({
          event: "stripe_webhook_ignored_unrecognized_price",
          eventId: subEventId,
          type: "customer.subscription.created",
          providerRef: subBadId,
        }),
      ],
      [
        JSON.stringify({
          event: "stripe_webhook_ignored_unrecognized_price",
          eventId: checkoutEventId,
          type: "checkout.session.completed",
          providerRef: piBadId,
        }),
      ],
    ]);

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
            disputed: false,
            metadata: {},
          };
        }
        return {
          id,
          customer: custId,
          payment_intent: piSub,
          refunded: true,
          disputed: false,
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
    const lifetimeEventId = idOf("evt");
    nextEvent = {
      id: lifetimeEventId,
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
    expect(logSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: "stripe_webhook_grant_synced",
        eventId: lifetimeEventId,
        type: "checkout.session.completed",
        providerRef: piLifetime,
        plan: "lifetime",
        status: "active",
      }),
    );

    // 2. Invoice payment failed -> re-syncs subscription (past_due keeps active)
    const invoiceEventId = idOf("evt");
    nextEvent = {
      id: invoiceEventId,
      type: "invoice.payment_failed",
      data: { object: { id: invId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({
      plan: "monthly",
      status: "active",
    });
    expect(logSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: "stripe_webhook_grant_synced",
        eventId: invoiceEventId,
        type: "invoice.payment_failed",
        providerRef: subId,
        plan: "monthly",
        status: "active",
      }),
    );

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
            disputed: false,
            metadata: {},
          };
        }
        return {
          id,
          customer: custId,
          payment_intent: piSub,
          refunded: true,
          disputed: false,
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
    const refundEventId = idOf("evt");
    nextEvent = {
      id: refundEventId,
      type: "charge.refunded",
      data: { object: { id: chLifetime } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piLifetime}`)).toMatchObject({
      status: "ended",
      endedReason: "refunded",
    });
    expect(logSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: "stripe_webhook_charge_refunded",
        eventId: refundEventId,
        type: "charge.refunded",
        providerRef: piLifetime,
      }),
    );

    // 5. Dispute and early fraud warning -> structured log + audit event, no grant change
    const disputeEventId = idOf("evt");
    nextEvent = {
      id: disputeEventId,
      type: "charge.dispute.created",
      data: { object: { id: dpId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    const warningEventId = idOf("evt");
    nextEvent = {
      id: warningEventId,
      type: "radar.early_fraud_warning.created",
      data: { object: { id: efwId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(warnSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: "stripe_webhook_dispute_created",
        eventId: disputeEventId,
        type: "charge.dispute.created",
        providerRef: dpId,
        status: "needs_response",
      }),
    );
    expect(warnSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: "stripe_webhook_early_fraud_warning",
        eventId: warningEventId,
        type: "radar.early_fraud_warning.created",
        providerRef: efwId,
        reason: "made_with_stolen_card",
      }),
    );
    expect(db.audits).toHaveLength(2);
    expect(db.audits.map((a) => a.action)).toEqual([
      "billing.dispute_created",
      "billing.early_fraud_warning_created",
    ]);
    expect(db.audits[1]).toMatchObject({
      userId: "user_1",
      action: "billing.early_fraud_warning_created",
      actorType: "system",
      metadata: {
        providerEventId: expect.any(String),
        providerRef: efwId,
        reason: "made_with_stolen_card",
      },
    });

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

  it("enforces erasure fence under user lock across subscription, lifetime checkout, charge refund, and dispute", async () => {
    const custId = idOf("cus");
    const subId = idOf("sub");
    const piId = idOf("pi");
    const chId = idOf("ch");
    const csId = idOf("cs");
    const dpId = idOf("dp");
    const db = makeFakeDb({ erasedUserIds: new Set(["user_erased"]) });
    const logSpy = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);

    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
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
      retrieveCheckoutSession: vi.fn(async () => ({
        id: csId,
        mode: "payment",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: piId,
        client_reference_id: "user_erased",
        metadata: { user_id: "user_erased", plan: "lifetime" },
        line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
      })),
      retrieveCharge: vi.fn(async () => ({
        id: chId,
        customer: custId,
        payment_intent: piId,
        refunded: true,
        disputed: false,
        metadata: { user_id: "user_erased" },
      })),
      retrieveDispute: vi.fn(async () => ({
        id: dpId,
        status: "needs_response",
        charge: chId,
        metadata: { user_id: "user_erased" },
      })),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    const evtSub = idOf("evt");
    nextEvent = {
      id: evtSub,
      type: "customer.subscription.created",
      data: { object: { id: subId } },
    };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.fenceTrace).toEqual([
      "user_lock:user-data:user_erased",
      expect.stringMatching(/^tombstone_check:/),
    ]);
    expect(logSpy).toHaveBeenCalledWith(
      JSON.stringify({
        event: "stripe_webhook_ignored_erased",
        eventId: evtSub,
        type: "customer.subscription.created",
      }),
    );

    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");

    // Seed an existing lifetime row to prove charge.refunded does not update when erased
    db.grants.set(`stripe:${piId}`, {
      userId: "user_erased",
      source: "stripe",
      plan: "lifetime",
      providerRef: piId,
      status: "active",
      currentPeriodEnd: null,
      endedReason: null,
    });
    nextEvent = { id: idOf("evt"), type: "charge.refunded", data: { object: { id: chId } } };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piId}`)?.status).toBe("active");

    nextEvent = { id: idOf("evt"), type: "charge.dispute.created", data: { object: { id: dpId } } };
    await service.handleWebhook(Buffer.from("{}"), "sig");

    expect(db.grants.size).toBe(1);
    expect(db.audits).toHaveLength(0);
  });

  it("treats an empty customer id on the subscription as missing and falls back to the checkout's customer", async () => {
    // The subscription carries customer "" and no metadata user; only the checkout session's
    // customer maps to user_1. An empty id must count as no id, so the `??` fallback is reached.
    const custId = idOf("cus");
    const subId = idOf("sub");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => ({
        id: idOf("evt"),
        type: "checkout.session.completed",
        data: { object: { id: idOf("cs") } },
      })),
      retrieveCheckoutSession: vi.fn(async () => ({
        id: idOf("cs"),
        mode: "subscription",
        payment_status: "paid",
        customer: custId,
        subscription: subId,
        payment_intent: null,
        client_reference_id: null,
        metadata: {},
      })),
      retrieveSubscription: vi.fn(async () => ({
        id: subId,
        customer: "",
        status: "active",
        metadata: {},
        items: {
          data: [
            { current_period_end: 1_900_000_000, price: { lookup_key: "flump_plus_monthly" } },
          ],
        },
      })),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    await service.handleWebhook(Buffer.from("{}"), "sig");

    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({
      userId: "user_1",
      plan: "monthly",
      status: "active",
    });
    expect(warnSpy).not.toHaveBeenCalled();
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
        disputed: false,
      })),
      retrieveDispute: vi.fn(async () => ({
        id: "dp_obj",
        status: "lost",
        charge: {
          id: "ch_obj",
          customer: { id: custId },
          payment_intent: piId,
          refunded: false,
          disputed: true,
        },
        metadata: { user_id: "user_1" },
      })),
      retrieveEarlyFraudWarning: vi.fn(async () => ({
        id: "efw_obj",
        fraud_type: "other",
        charge: {
          id: "ch_obj2",
          customer: null,
          payment_intent: null,
          refunded: false,
          disputed: false,
        },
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
    expect(stripe.retrieveSubscription).toHaveBeenCalledWith(subId);
    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({ plan: "annual", status: "active" });

    // Invoice without subscription id -> no-op (does not call retrieveSubscription)
    vi.mocked(stripe.retrieveSubscription).mockClear();
    nextEvent = { id: idOf("evt"), type: "invoice.paid", data: { object: { id: idOf("in") } } };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(stripe.retrieveSubscription).not.toHaveBeenCalled();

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

    // Unpaid payment checkout -> no-op (does not acquire lock or re-fetch inside tx)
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
    const locksBeforeUnpaid = db.locksAcquired.length;
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.async_payment_succeeded",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.has(`stripe:${piId}`)).toBe(false);
    expect(db.locksAcquired).toHaveLength(locksBeforeUnpaid);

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

  it("does not grant lifetime when charge.refunded arrives before checkout.session.completed", async () => {
    const custId = idOf("cus");
    const piId = idOf("pi");
    const chId = idOf("ch");
    const csId = idOf("cs");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const logSpy = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);

    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
      retrieveCharge: vi.fn(async () => ({
        id: chId,
        customer: custId,
        payment_intent: piId,
        refunded: true,
        disputed: false,
        metadata: {},
      })),
      retrieveCheckoutSession: vi.fn(async () => ({
        id: csId,
        mode: "payment",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: piId,
        client_reference_id: "user_1",
        metadata: { user_id: "user_1", plan: "lifetime" },
        line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
      })),
      listPaymentIntentCharges: vi.fn(async () => [
        {
          id: chId,
          customer: custId,
          payment_intent: piId,
          refunded: true,
          disputed: false,
          metadata: {},
        },
      ]),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // 1. Out-of-order charge.refunded arrives before checkout.session.completed (UPDATE finds 0 rows)
    nextEvent = { id: idOf("evt"), type: "charge.refunded", data: { object: { id: chId } } };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.grants.size).toBe(0);

    // 2. Late checkout.session.completed arrives -> re-fetches charge inside lock and skips grant
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
      received: true,
    });
    expect(db.grants.has(`stripe:${piId}`)).toBe(false);
    expect(stripe.listPaymentIntentCharges).toHaveBeenCalledWith(piId);
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining("stripe_webhook_lifetime_skipped_refunded"),
    );
  });

  it("never reactivates a refunded lifetime grant on replayed checkout (both Stripe check and SQL guard)", async () => {
    const custId = idOf("cus");
    const piId = idOf("pi");
    const chId = idOf("ch");
    const csId = idOf("cs");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });

    let chargeRefunded = false;
    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
      retrieveCheckoutSession: vi.fn(async () => ({
        id: csId,
        mode: "payment",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: piId,
        client_reference_id: "user_1",
        metadata: { user_id: "user_1", plan: "lifetime" },
        line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
      })),
      retrieveCharge: vi.fn(async () => ({
        id: chId,
        customer: custId,
        payment_intent: piId,
        refunded: chargeRefunded,
        disputed: false,
        metadata: {},
      })),
      listPaymentIntentCharges: vi.fn(async () => [
        {
          id: chId,
          customer: custId,
          payment_intent: piId,
          refunded: chargeRefunded,
          disputed: false,
          metadata: {},
        },
      ]),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // 1. Initial lifetime checkout -> active grant
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piId}`)).toMatchObject({ status: "active", endedReason: null });

    // 2. Full refund -> ended/refunded
    chargeRefunded = true;
    nextEvent = { id: idOf("evt"), type: "charge.refunded", data: { object: { id: chId } } };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piId}`)).toMatchObject({
      status: "ended",
      endedReason: "refunded",
    });

    // 3. Replayed checkout with new event_id while charge reports refunded: true -> stays ended/refunded
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piId}`)).toMatchObject({
      status: "ended",
      endedReason: "refunded",
    });

    // 4. SQL defense-in-depth: even if Stripe charge list appears non-refunded, upsert never reactivates ended_reason='refunded'
    vi.mocked(stripe.listPaymentIntentCharges).mockResolvedValueOnce([
      {
        id: chId,
        customer: custId,
        payment_intent: piId,
        refunded: false,
        disputed: false,
        metadata: {},
      },
    ]);
    vi.mocked(stripe.listChargeDisputes).mockClear();
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(stripe.listChargeDisputes).not.toHaveBeenCalled();
    expect(db.grants.get(`stripe:${piId}`)).toMatchObject({
      status: "ended",
      endedReason: "refunded",
    });
  });

  it("refuses lifetime grant when charge has a lost dispute, but allows open disputes or empty charge list", async () => {
    const custId = idOf("cus");
    const piLost = idOf("pi_lost");
    const piOpen = idOf("pi_open");
    const piEmpty = idOf("pi_empty");
    const chLost = idOf("ch_lost");
    const chOpen = idOf("ch_open");
    const csLost = idOf("cs_lost");
    const csOpen = idOf("cs_open");
    const csEmpty = idOf("cs_empty");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const logSpy = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);

    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
      retrieveCheckoutSession: vi.fn(async (id: string) => ({
        id,
        mode: "payment",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: id === csLost ? piLost : id === csOpen ? piOpen : piEmpty,
        client_reference_id: "user_1",
        metadata: { user_id: "user_1", plan: "lifetime" },
        line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
      })),
      listPaymentIntentCharges: vi.fn(async (pi: string) => {
        if (pi === piLost) {
          return [
            {
              id: chLost,
              customer: custId,
              payment_intent: piLost,
              refunded: false,
              disputed: true,
              metadata: {},
            },
          ];
        }
        if (pi === piOpen) {
          return [
            {
              id: chOpen,
              customer: custId,
              payment_intent: piOpen,
              refunded: false,
              disputed: true,
              metadata: {},
            },
          ];
        }
        return [];
      }),
      listChargeDisputes: vi.fn(async (chId: string) =>
        chId === chLost
          ? [
              { id: "dp_won", status: "won" },
              { id: "dp_lost", status: "lost" },
            ]
          : [{ id: "dp_open", status: "needs_response" }],
      ),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // 1. Disputed-lost -> skipped, no grant
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csLost } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.has(`stripe:${piLost}`)).toBe(false);
    expect(stripe.listChargeDisputes).toHaveBeenCalledWith(chLost);
    expect(logSpy).toHaveBeenCalledWith(
      expect.stringContaining("stripe_webhook_lifetime_skipped_dispute_lost"),
    );

    // 2. Disputed-open (needs_response) -> grant created
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csOpen } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piOpen}`)).toMatchObject({
      plan: "lifetime",
      status: "active",
    });

    // 3. Empty charges list -> grant created without calling listChargeDisputes
    vi.mocked(stripe.listChargeDisputes).mockClear();
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csEmpty } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${piEmpty}`)).toMatchObject({
      plan: "lifetime",
      status: "active",
    });
    expect(stripe.listChargeDisputes).not.toHaveBeenCalled();
  });

  it("acquires per-ref lock before inside-tx Stripe fetches and honours re-fetched lifetime/refund state", async () => {
    const custId = idOf("cus");
    const piLifetime = idOf("pi_lt");
    const piRefund = idOf("pi_ref");
    const csId = idOf("cs");
    const chId = idOf("ch");
    const trace: Array<string> = [];
    const db = makeFakeDb({
      customerUser: new Map([[custId, "user_1"]]),
      onLock: (key) => trace.push(`lock:${key}`),
    });

    let sessionCall = 0;
    let chargeCall = 0;
    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
      retrieveCheckoutSession: vi.fn(async () => {
        sessionCall += 1;
        trace.push(`session:${sessionCall}`);
        return {
          id: csId,
          mode: sessionCall === 3 ? "setup" : "payment",
          payment_status: sessionCall === 2 ? "unpaid" : "paid",
          customer: custId,
          subscription: null,
          payment_intent: piLifetime,
          client_reference_id: "user_1",
          metadata: { user_id: "user_1" },
          line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
        };
      }),
      retrieveCharge: vi.fn(async () => {
        chargeCall += 1;
        trace.push(`charge:${chargeCall}`);
        return {
          id: chId,
          customer: custId,
          payment_intent: piRefund,
          refunded: chargeCall === 1,
          disputed: false,
          metadata: {},
        };
      }),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // 1. Lifetime checkout: discoverTarget sees paid, inside-lock re-fetch sees unpaid -> no grant
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(trace).toEqual(["session:1", `lock:stripe_grant:${piLifetime}`, "session:2"]);
    expect(db.grants.has(`stripe:${piLifetime}`)).toBe(false);

    // 2. Lifetime checkout: discoverTarget sees payment+paid, inside-lock re-fetch sees mode=setup -> no grant
    sessionCall = 1; // call 2 in discoverTarget (payment+paid), call 3 inside lock (setup+paid)
    vi.mocked(stripe.retrieveCheckoutSession)
      .mockResolvedValueOnce({
        id: csId,
        mode: "payment",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: piLifetime,
        client_reference_id: "user_1",
        metadata: { user_id: "user_1" },
        line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
      })
      .mockResolvedValueOnce({
        id: csId,
        mode: "setup",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: piLifetime,
        client_reference_id: "user_1",
        metadata: { user_id: "user_1" },
        line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
      });
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.has(`stripe:${piLifetime}`)).toBe(false);

    // 3. Charge refund: discoverTarget sees refunded: true, inside-lock re-fetch sees refunded: false -> grant stays active
    db.grants.set(`stripe:${piRefund}`, {
      userId: "user_1",
      source: "stripe",
      plan: "lifetime",
      providerRef: piRefund,
      status: "active",
      currentPeriodEnd: null,
      endedReason: null,
    });
    trace.length = 0;
    nextEvent = { id: idOf("evt"), type: "charge.refunded", data: { object: { id: chId } } };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(trace).toEqual(["charge:1", `lock:stripe_grant:${piRefund}`, "charge:2"]);
    expect(db.grants.get(`stripe:${piRefund}`)?.status).toBe("active");
  });

  it("handles missing items/price, kind:none short-circuits without warnings or locks, invoice.paid, dispute precedence, and unmatched users", async () => {
    const custId = idOf("cus");
    const subId = idOf("sub");
    const piId = idOf("pi");
    const chId = idOf("ch");
    const csId = idOf("cs");
    const invId = idOf("in");
    const db = makeFakeDb({ customerUser: new Map([[custId, "user_1"]]) });
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);

    let nextEvent!: BillingStripeEvent;
    const stripe = makeStripeStub({
      verifyWebhookEvent: vi.fn(() => nextEvent),
      retrieveSubscription: vi.fn(async () => ({
        id: subId,
        customer: custId,
        status: "active",
        items: {
          data: [
            { current_period_end: 1_900_000_000, price: { lookup_key: "flump_plus_monthly" } },
          ],
        },
      })),
      retrieveInvoice: vi.fn(async () => ({
        id: invId,
        customer: custId,
        parent: { subscription_details: { subscription: subId } },
      })),
      retrieveCheckoutSession: vi.fn(async () => ({
        id: csId,
        mode: "setup",
        payment_status: "paid",
        customer: custId,
        subscription: null,
        payment_intent: piId,
        client_reference_id: null,
        metadata: null,
      })),
      retrieveCharge: vi.fn(async () => ({
        id: chId,
        customer: null,
        payment_intent: piId,
        refunded: true,
        disputed: false,
        metadata: null,
      })),
      retrieveDispute: vi.fn(async () => ({
        id: "dp_1",
        status: "warning_needs_response",
        charge: {
          id: "ch_emb",
          customer: null,
          payment_intent: piId,
          refunded: false,
          disputed: true,
          metadata: { user_id: "user_from_charge" },
        },
        metadata: { user_id: "   " },
      })),
    });
    const service = new StripeWebhookService(db.dataSource, stripe);

    // 1. No-op events (kind: "none") must NOT acquire locks, warn, or write grants/audits
    const noOpCases: Array<() => void> = [
      () => {
        const nullObjData: NonNullable<BillingStripeEvent["data"]> = {};
        Reflect.set(nullObjData, "object", null);
        nextEvent = {
          id: idOf("evt"),
          type: "customer.subscription.created",
          data: nullObjData,
        };
      },
      () => {
        nextEvent = {
          id: idOf("evt"),
          type: "customer.subscription.created",
          data: { object: { id: 123 } },
        };
      },
      () => {
        nextEvent = {
          id: idOf("evt"),
          type: "checkout.session.completed",
          data: { object: { id: csId } },
        };
      },
      () => {
        vi.mocked(stripe.retrieveCheckoutSession).mockResolvedValueOnce({
          id: csId,
          mode: "subscription",
          payment_status: "paid",
          customer: custId,
          subscription: "",
          payment_intent: null,
          client_reference_id: null,
          metadata: null,
        });
        nextEvent = {
          id: idOf("evt"),
          type: "checkout.session.completed",
          data: { object: { id: csId } },
        };
      },
      () => {
        vi.mocked(stripe.retrieveCheckoutSession).mockResolvedValueOnce({
          id: csId,
          mode: "payment",
          payment_status: "paid",
          customer: custId,
          subscription: null,
          payment_intent: "",
          client_reference_id: null,
          metadata: null,
        });
        nextEvent = {
          id: idOf("evt"),
          type: "checkout.session.completed",
          data: { object: { id: csId } },
        };
      },
      () => {
        vi.mocked(stripe.retrieveCharge).mockResolvedValueOnce({
          id: chId,
          customer: custId,
          payment_intent: piId,
          refunded: false,
          disputed: false,
        });
        nextEvent = { id: idOf("evt"), type: "charge.refunded", data: { object: { id: chId } } };
      },
      () => {
        vi.mocked(stripe.retrieveCharge).mockResolvedValueOnce({
          id: chId,
          customer: custId,
          payment_intent: "",
          refunded: true,
          disputed: false,
        });
        nextEvent = { id: idOf("evt"), type: "charge.refunded", data: { object: { id: chId } } };
      },
      () => {
        vi.mocked(stripe.retrieveInvoice).mockResolvedValueOnce({
          id: invId,
          customer: custId,
          parent: { subscription_details: { subscription: null } },
        });
        nextEvent = { id: idOf("evt"), type: "invoice.paid", data: { object: { id: invId } } };
      },
      () => {
        nextEvent = { id: idOf("evt"), type: "customer.updated", data: { object: { id: custId } } };
      },
    ];
    for (const setup of noOpCases) {
      setup();
      await expect(service.handleWebhook(Buffer.from("{}"), "sig")).resolves.toEqual({
        received: true,
      });
    }
    expect(warnSpy).not.toHaveBeenCalled();
    expect(db.locksAcquired).toHaveLength(0);
    expect(db.grants.size).toBe(0);
    expect(db.audits).toHaveLength(0);

    // 2. invoice.paid syncs subscription grant
    nextEvent = { id: idOf("evt"), type: "invoice.paid", data: { object: { id: invId } } };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.grants.get(`stripe:${subId}`)).toMatchObject({ plan: "monthly", status: "active" });

    // 3. Missing items / missing price on subscription & lifetime checkout -> ignored with warning
    vi.mocked(stripe.retrieveSubscription).mockResolvedValueOnce({
      id: "sub_no_items",
      customer: custId,
      status: "active",
    });
    nextEvent = {
      id: idOf("evt"),
      type: "customer.subscription.created",
      data: { object: { id: "sub_no_items" } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    vi.mocked(stripe.retrieveSubscription).mockResolvedValueOnce({
      id: "sub_null_price",
      customer: custId,
      status: "active",
      items: { data: [{ current_period_end: 1_900_000_000, price: null }] },
    });
    nextEvent = {
      id: idOf("evt"),
      type: "customer.subscription.created",
      data: { object: { id: "sub_null_price" } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");

    for (const lineItems of [undefined, { data: [{ price: null }] }]) {
      vi.mocked(stripe.retrieveCheckoutSession)
        .mockResolvedValueOnce({
          id: csId,
          mode: "payment",
          payment_status: "paid",
          customer: custId,
          subscription: null,
          payment_intent: piId,
          client_reference_id: "user_1",
          metadata: { user_id: "user_1" },
          line_items: lineItems,
        })
        .mockResolvedValueOnce({
          id: csId,
          mode: "payment",
          payment_status: "paid",
          customer: custId,
          subscription: null,
          payment_intent: piId,
          client_reference_id: "user_1",
          metadata: { user_id: "user_1" },
          line_items: lineItems,
        });
      nextEvent = {
        id: idOf("evt"),
        type: "checkout.session.completed",
        data: { object: { id: csId } },
      };
      await service.handleWebhook(Buffer.from("{}"), "sig");
    }
    expect(db.grants.has(`stripe:${piId}`)).toBe(false);

    // 4. Dispute: blank dispute metadata falls back to embedded charge metadata without retrieveCharge;
    //    non-blank dispute metadata overrides embedded charge metadata.
    vi.mocked(stripe.retrieveCharge).mockClear();
    nextEvent = {
      id: idOf("evt"),
      type: "charge.dispute.created",
      data: { object: { id: "dp_1" } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(stripe.retrieveCharge).not.toHaveBeenCalled();
    expect(db.audits.at(-1)).toMatchObject({ userId: "user_from_charge" });

    vi.mocked(stripe.retrieveDispute).mockResolvedValueOnce({
      id: "dp_2",
      status: "lost",
      charge: {
        id: "ch_emb",
        customer: null,
        payment_intent: piId,
        refunded: false,
        disputed: true,
        metadata: { user_id: "user_from_charge" },
      },
      metadata: { user_id: "user_from_dispute" },
    });
    nextEvent = {
      id: idOf("evt"),
      type: "charge.dispute.created",
      data: { object: { id: "dp_2" } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.audits.at(-1)).toMatchObject({ userId: "user_from_dispute" });

    // 5. Unmatched lifetime checkout and charge refund log unmatched and write nothing
    warnSpy.mockClear();
    db.customerLookups.length = 0;
    const lifetimeNoUser = {
      id: csId,
      mode: "payment",
      payment_status: "paid",
      customer: null,
      subscription: null,
      payment_intent: "pi_unmatched",
      client_reference_id: null,
      metadata: null,
      line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
    };
    vi.mocked(stripe.retrieveCheckoutSession)
      .mockResolvedValueOnce(lifetimeNoUser)
      .mockResolvedValueOnce(lifetimeNoUser);
    nextEvent = {
      id: idOf("evt"),
      type: "checkout.session.completed",
      data: { object: { id: csId } },
    };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(db.customerLookups).toEqual([]);
    expect(db.grants.has("stripe:pi_unmatched")).toBe(false);

    db.grants.set(`stripe:${piId}`, {
      userId: "other_user",
      source: "stripe",
      plan: "lifetime",
      providerRef: piId,
      status: "active",
      currentPeriodEnd: null,
      endedReason: null,
    });
    db.grantUpdates.length = 0;
    nextEvent = { id: idOf("evt"), type: "charge.refunded", data: { object: { id: chId } } };
    await service.handleWebhook(Buffer.from("{}"), "sig");
    expect(warnSpy).toHaveBeenCalledTimes(2);
    expect(db.grantUpdates).toEqual([]);
    expect(db.grants.get(`stripe:${piId}`)?.status).toBe("active");
  });

  describe("charge.dispute.closed", () => {
    it("ends a lifetime grant on a lost dispute without touching subscriptions, and audits ids and status only", async () => {
      const t = setUpDisputeClosed({ invoiceId: null, subId: null });
      t.seedGrant({
        userId: "user_1",
        source: "stripe",
        plan: "lifetime",
        providerRef: t.piId,
        status: "active",
        currentPeriodEnd: null,
        endedReason: null,
      });

      const eventId = await t.send("charge.dispute.closed", t.dpId);

      expect(t.db.grants.get(`stripe:${t.piId}`)).toMatchObject({
        status: "ended",
        endedReason: "dispute_lost",
      });
      expect(t.db.grantUpdates).toEqual([["user_1", t.piId]]);
      expect(t.db.locksAcquired).toContain(`stripe_grant:${t.piId}`);
      expect(t.stripe.cancelSubscription).not.toHaveBeenCalled();
      expect(t.stripe.retrieveSubscription).not.toHaveBeenCalled();
      expect(t.stripe.findPaymentIntentInvoiceId).toHaveBeenCalledWith(t.piId);
      expect(t.stripe.retrieveInvoice).not.toHaveBeenCalled();
      // Discovery fetches the dispute once, then it is re-fetched inside the lock.
      expect(t.stripe.retrieveDispute).toHaveBeenCalledTimes(2);
      expect(t.db.audits).toEqual([
        expect.objectContaining({
          userId: "user_1",
          action: "billing.dispute_closed",
          actorType: "system",
          metadata: {
            providerEventId: eventId,
            providerRef: t.dpId,
            status: "lost",
            reason: "dispute_lost",
          },
        }),
      ]);
      expect(t.warnSpy).toHaveBeenCalledWith(
        JSON.stringify({
          event: "stripe_webhook_dispute_closed",
          eventId,
          type: "charge.dispute.closed",
          providerRef: t.dpId,
          grantRef: t.piId,
          status: "lost",
        }),
      );
    });

    it("ends a subscription grant on a lost dispute and cancels the subscription once; a later subscription.updated(active) does not revive it", async () => {
      const subId = idOf("sub");
      const invoiceId = idOf("in");
      const t = setUpDisputeClosed({ invoiceId, subId });
      t.seedGrant({
        userId: "user_1",
        source: "stripe",
        plan: "monthly",
        providerRef: subId,
        status: "active",
        currentPeriodEnd: new Date(1_900_000_000_000),
        endedReason: null,
      });

      await t.send("charge.dispute.closed", t.dpId);

      expect(t.stripe.retrieveInvoice).toHaveBeenCalledWith(invoiceId);
      expect(t.db.locksAcquired).toContain(`stripe_grant:${subId}`);
      expect(t.db.locksAcquired).not.toContain(`stripe_grant:${t.piId}`);
      expect(t.db.grants.get(`stripe:${subId}`)).toMatchObject({
        plan: "monthly",
        status: "ended",
        endedReason: "dispute_lost",
      });
      expect(t.stripe.cancelSubscription).toHaveBeenCalledTimes(1);
      expect(t.stripe.cancelSubscription).toHaveBeenCalledWith(subId);

      // Stripe later reports the subscription active again (or replays an old update): stays ended.
      vi.mocked(t.stripe.retrieveSubscription).mockResolvedValueOnce({
        id: subId,
        customer: t.custId,
        status: "active",
        metadata: {},
        items: {
          data: [
            { current_period_end: 1_950_000_000, price: { lookup_key: "flump_plus_monthly" } },
          ],
        },
      });
      await t.send("customer.subscription.updated", subId);
      expect(t.db.grants.get(`stripe:${subId}`)).toMatchObject({
        status: "ended",
        endedReason: "dispute_lost",
        currentPeriodEnd: new Date(1_900_000_000_000),
      });

      // A second lost dispute on an already cancelled subscription does not cancel again.
      await t.send("charge.dispute.closed", t.dpId);
      expect(t.stripe.cancelSubscription).toHaveBeenCalledTimes(1);
    });

    it("changes nothing on a won dispute or any other closed status, and only logs and audits", async () => {
      const subId = idOf("sub");
      const t = setUpDisputeClosed({ invoiceId: idOf("in"), subId });
      t.seedGrant({
        userId: "user_1",
        source: "stripe",
        plan: "annual",
        providerRef: subId,
        status: "active",
        currentPeriodEnd: new Date(1_900_000_000_000),
        endedReason: null,
      });

      for (const status of ["won", "warning_closed"]) {
        t.setDisputeStatus(status);
        await t.send("charge.dispute.closed", t.dpId);
      }

      expect(t.db.grants.get(`stripe:${subId}`)).toMatchObject({
        status: "active",
        endedReason: null,
      });
      expect(t.db.grantUpdates).toEqual([]);
      expect(t.stripe.cancelSubscription).not.toHaveBeenCalled();
      expect(t.stripe.retrieveSubscription).not.toHaveBeenCalled();
      expect(t.db.audits.map((a) => [a.action, a.metadata?.status, a.metadata?.reason])).toEqual([
        ["billing.dispute_closed", "won", undefined],
        ["billing.dispute_closed", "warning_closed", undefined],
      ]);
      expect(t.warnSpy).toHaveBeenCalledWith(expect.stringContaining('"grantRef":null'));
    });

    it("decides on the dispute re-fetched inside the lock, not the status seen at discovery", async () => {
      const t = setUpDisputeClosed({ invoiceId: null, subId: null });
      t.seedGrant({
        userId: "user_1",
        source: "stripe",
        plan: "lifetime",
        providerRef: t.piId,
        status: "active",
        currentPeriodEnd: null,
        endedReason: null,
      });
      vi.mocked(t.stripe.retrieveDispute)
        .mockResolvedValueOnce({ id: t.dpId, charge: idOf("ch"), status: "lost", metadata: {} })
        .mockResolvedValueOnce({ id: t.dpId, charge: idOf("ch"), status: "won", metadata: {} });

      await t.send("charge.dispute.closed", t.dpId);

      expect(t.db.grants.get(`stripe:${t.piId}`)?.status).toBe("active");
      expect(t.db.audits.at(-1)?.metadata).toMatchObject({ status: "won" });
    });

    it("treats a duplicate event as a no-op and never reactivates a grant ended by a lost dispute on a replayed checkout", async () => {
      const t = setUpDisputeClosed({ invoiceId: null, subId: null });
      t.seedGrant({
        userId: "user_1",
        source: "stripe",
        plan: "lifetime",
        providerRef: t.piId,
        status: "active",
        currentPeriodEnd: null,
        endedReason: null,
      });

      const eventId = await t.send("charge.dispute.closed", t.dpId);
      await t.send("charge.dispute.closed", t.dpId, eventId);

      expect(t.stripe.retrieveDispute).toHaveBeenCalledTimes(2);
      expect(t.db.audits).toHaveLength(1);
      expect(t.db.grantUpdates).toHaveLength(1);

      // Replayed lifetime checkout whose charge list hides the dispute: SQL guard keeps it ended.
      vi.mocked(t.stripe.retrieveCheckoutSession).mockResolvedValue({
        id: "cs_replay",
        mode: "payment",
        payment_status: "paid",
        customer: t.custId,
        subscription: null,
        payment_intent: t.piId,
        client_reference_id: "user_1",
        metadata: { user_id: "user_1", plan: "lifetime" },
        line_items: { data: [{ price: { lookup_key: "flump_plus_lifetime" } }] },
      });
      await t.send("checkout.session.completed", "cs_replay");
      expect(t.db.grants.get(`stripe:${t.piId}`)).toMatchObject({
        status: "ended",
        endedReason: "dispute_lost",
      });
    });

    it("falls back to the dispute's then the charge's metadata user when the customer is unknown", async () => {
      const t = setUpDisputeClosed({ invoiceId: null, subId: null });
      const unknownCustomer = idOf("cus_unknown");
      const chargeWithUser = (userId: string) => ({
        id: idOf("ch"),
        customer: unknownCustomer,
        payment_intent: null,
        refunded: false,
        disputed: true,
        metadata: { user_id: userId },
      });

      // Dispute metadata empty: the charge's user is used.
      vi.mocked(t.stripe.retrieveCharge).mockResolvedValueOnce(chargeWithUser("user_2"));
      await t.send("charge.dispute.closed", t.dpId);

      // Dispute metadata set: it wins over the charge's.
      vi.mocked(t.stripe.retrieveDispute).mockResolvedValueOnce({
        id: t.dpId,
        charge: idOf("ch"),
        status: "won",
        metadata: { user_id: "user_3" },
      });
      vi.mocked(t.stripe.retrieveCharge).mockResolvedValueOnce(chargeWithUser("user_2"));
      await t.send("charge.dispute.closed", t.dpId);

      expect(t.db.audits.map((a) => a.userId)).toEqual(["user_2", "user_3"]);
    });

    it("audits only, with no lock or grant change, when the disputed charge has no payment intent or the user is unmatched", async () => {
      const t = setUpDisputeClosed({ invoiceId: null, subId: null });
      vi.mocked(t.stripe.retrieveCharge).mockResolvedValueOnce({
        id: idOf("ch"),
        customer: t.custId,
        payment_intent: null,
        refunded: false,
        disputed: true,
        metadata: {},
      });

      await t.send("charge.dispute.closed", t.dpId);

      expect(t.stripe.findPaymentIntentInvoiceId).not.toHaveBeenCalled();
      expect(t.db.locksAcquired).toEqual([]);
      expect(t.db.grantUpdates).toEqual([]);
      expect(t.db.audits).toEqual([
        expect.objectContaining({
          action: "billing.dispute_closed",
          metadata: expect.objectContaining({ status: "lost" }),
        }),
      ]);
      expect(t.db.audits[0]?.metadata).not.toHaveProperty("reason");

      // Unmatched customer: nothing written, nothing cancelled.
      vi.mocked(t.stripe.retrieveCharge).mockResolvedValueOnce({
        id: idOf("ch"),
        customer: idOf("cus_unknown"),
        payment_intent: t.piId,
        refunded: false,
        disputed: true,
        metadata: {},
      });
      await t.send("charge.dispute.closed", t.dpId);
      expect(t.db.audits).toHaveLength(1);
      expect(t.db.grantUpdates).toEqual([]);
    });
  });
});
