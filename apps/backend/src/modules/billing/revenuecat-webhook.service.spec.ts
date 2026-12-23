import { randomBytes } from "node:crypto";
import {
  BadRequestException,
  Logger,
  ServiceUnavailableException,
  UnauthorizedException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import type { EntityManager } from "typeorm";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import type { RevenueCatEvent } from "../../billing/revenuecat";
import { caught } from "../../testing/caught";
import { TOMBSTONE_KEY_ENV_VAR, tombstoneSubjectHash } from "../privacy/tombstone-key";
import { RevenueCatWebhookService } from "./revenuecat-webhook.service";

const randHex = () => randomBytes(6).toString("hex");
const TOMBSTONE_KEY = "t".repeat(32);
// A sample user id, built at runtime (AGENTS.md section 15).
const USER = ["user", "rc", "known"].join("_");
// 2027-01-20T00:00:00.000Z
const EXPIRES_MS = Date.UTC(2027, 0, 20);

interface Call {
  sql: string;
  params: Array<unknown>;
}

/** A fake DataSource that records each statement and answers the lookups the service makes. */
function makeDb(
  opts: { knownUsers?: Array<string>; erased?: Array<string>; seenEvents?: Array<string> } = {},
) {
  const calls: Array<Call> = [];
  const known = new Set(opts.knownUsers ?? [USER]);
  const erased = new Set((opts.erased ?? []).map((u) => tombstoneSubjectHash(TOMBSTONE_KEY, u)));
  const events = new Set(opts.seenEvents ?? []);
  let transactions = 0;

  const query = vi.fn(async (sql: string, params: Array<unknown> = []) => {
    calls.push({ sql, params });
    if (sql.includes('SELECT 1 AS "found" FROM "billing_events"')) {
      return events.has(String(params[0])) ? [{ found: 1 }] : [];
    }
    if (sql.includes('INSERT INTO "billing_events"')) {
      const id = String(params[0]);
      if (events.has(id)) {
        return [];
      }
      events.add(id);
      return [{ event_id: id }];
    }
    if (sql.includes('FROM "terms_acceptances"')) {
      return known.has(String(params[0])) ? [{ found: 1 }] : [];
    }
    return [];
  });
  const ds = new DataSource({ type: "postgres" });
  const manager = ds.createEntityManager();
  Reflect.set(manager, "query", query);
  Reflect.set(manager, "getRepository", () => ({
    exists: async ({ where }: { where: { subjectHash: string } }) => erased.has(where.subjectHash),
  }));
  Reflect.set(ds, "query", query);
  Reflect.set(ds, "transaction", async (fn: (em: EntityManager) => Promise<void>) => {
    transactions += 1;
    await fn(manager);
  });
  return {
    ds,
    calls,
    transactions: () => transactions,
    grantWrites: () => calls.filter((c) => c.sql.includes('"entitlement_grants"')),
  };
}

const body = (event: Partial<RevenueCatEvent>) =>
  Buffer.from(JSON.stringify({ api_version: "1.0", event }), "utf8");

const purchase = (overrides: Partial<RevenueCatEvent> = {}): RevenueCatEvent => ({
  id: `evt-${randHex()}`,
  type: "INITIAL_PURCHASE",
  app_user_id: USER,
  product_id: "flump_plus_annual",
  store: "PLAY_STORE",
  environment: "PRODUCTION",
  expiration_at_ms: EXPIRES_MS,
  original_transaction_id: "GPA.1234-5678",
  ...overrides,
});

describe("RevenueCatWebhookService", () => {
  const secret = ["Bearer", randHex()].join(" ");

  beforeEach(() => {
    vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", secret);
    vi.stubEnv(TOMBSTONE_KEY_ENV_VAR, TOMBSTONE_KEY);
    vi.spyOn(Logger.prototype, "log").mockImplementation(() => {});
    vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("answers 503 billing_unavailable while REVENUECAT_WEBHOOK_AUTH is unset, before any query", async () => {
    vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", "");
    const db = makeDb();
    const err = await caught(
      new RevenueCatWebhookService(db.ds).handleWebhook(body(purchase()), secret),
      ServiceUnavailableException,
    );
    expect(err.getResponse()).toMatchObject({
      code: "billing_unavailable",
    });
    expect(db.calls).toEqual([]);
  });

  it("refuses a wrong or missing Authorization header with 401 and touches nothing", async () => {
    const db = makeDb();
    const service = new RevenueCatWebhookService(db.ds);
    expect(
      (
        await caught(service.handleWebhook(body(purchase()), `${secret}x`), UnauthorizedException)
      ).getStatus(),
    ).toBe(401);
    expect(
      (
        await caught(service.handleWebhook(body(purchase()), undefined), UnauthorizedException)
      ).getStatus(),
    ).toBe(401);
    expect(db.calls).toEqual([]);
  });

  it("refuses a parsed (non-raw), non-JSON or malformed body with 400", async () => {
    const db = makeDb();
    const service = new RevenueCatWebhookService(db.ds);
    expect(
      (
        await caught(service.handleWebhook({ event: purchase() }, secret), BadRequestException)
      ).getStatus(),
    ).toBe(400);
    expect(
      (
        await caught(service.handleWebhook(Buffer.from("{nope"), secret), BadRequestException)
      ).getStatus(),
    ).toBe(400);
    expect(
      (
        await caught(service.handleWebhook(body({ type: "RENEWAL" }), secret), BadRequestException)
      ).getStatus(),
    ).toBe(400);
    expect(db.calls).toEqual([]);
  });

  it("records the prefixed event id and upserts an active Play grant for a known user", async () => {
    const db = makeDb();
    const event = purchase();
    await expect(
      new RevenueCatWebhookService(db.ds).handleWebhook(body(event), secret),
    ).resolves.toEqual({ received: true });

    const insertEvent = db.calls.find((c) => c.sql.includes('INSERT INTO "billing_events"'));
    expect(insertEvent?.params).toEqual([`revenuecat:${event.id}`, "revenuecat.INITIAL_PURCHASE"]);
    const lock = db.calls.find((c) => c.sql.includes("pg_advisory_xact_lock(hashtext($1))"));
    expect(lock?.params).toEqual(["revenuecat_grant:play:GPA.1234-5678"]);
    const writes = db.grantWrites();
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params).toEqual([
      USER,
      "play",
      "annual",
      "GPA.1234-5678",
      new Date("2027-01-20T00:00:00.000Z"),
      null,
      1,
      null,
      false,
      null,
      "active",
      null,
    ]);
  });

  it("answers 200 for a duplicate delivery without opening a transaction", async () => {
    const event = purchase();
    const db = makeDb({ seenEvents: [`revenuecat:${event.id}`] });
    await expect(
      new RevenueCatWebhookService(db.ds).handleWebhook(body(event), secret),
    ).resolves.toEqual({ received: true });
    expect(db.transactions()).toBe(0);
    expect(db.grantWrites()).toEqual([]);
  });

  it("writes no grant for an unknown user or an erased one, but records the event", async () => {
    for (const db of [makeDb({ knownUsers: [] }), makeDb({ erased: [USER] })]) {
      await new RevenueCatWebhookService(db.ds).handleWebhook(body(purchase()), secret);
      expect(db.grantWrites()).toEqual([]);
      expect(db.calls.some((c) => c.sql.includes('INSERT INTO "billing_events"'))).toBe(true);
    }
  });

  it("queues an erased user's RevenueCat customer again when an event still names them", async () => {
    const queued = (db: ReturnType<typeof makeDb>) =>
      db.calls
        .filter((c) => c.sql.includes('INSERT INTO "revenuecat_customer_deletions"'))
        .map((c) => c.params);
    const erased = makeDb({ erased: [USER] });
    await new RevenueCatWebhookService(erased.ds).handleWebhook(body(purchase()), secret);
    expect(queued(erased)).toEqual([[USER]]);

    const moved = makeDb({ erased: ["user_old"] });
    await new RevenueCatWebhookService(moved.ds).handleWebhook(
      body(
        purchase({
          type: "TRANSFER",
          transferred_from: ["user_old", "user_live"],
          transferred_to: [USER],
        }),
      ),
      secret,
    );
    expect(queued(moved)).toEqual([["user_old"]]);

    // A live account and an id Flump never knew are never queued.
    for (const db of [makeDb(), makeDb({ knownUsers: [] })]) {
      await new RevenueCatWebhookService(db.ds).handleWebhook(body(purchase()), secret);
      expect(queued(db)).toEqual([]);
    }
  });

  it("records an ignored event (anonymous id) and writes no grant", async () => {
    const db = makeDb();
    await new RevenueCatWebhookService(db.ds).handleWebhook(
      body(purchase({ app_user_id: "$RCAnonymousID:abc" })),
      secret,
    );
    expect(db.grantWrites()).toEqual([]);
    expect(db.transactions()).toBe(1);
  });

  it("a refund ends the grant whatever its period; an expiry keeps the stale-period guard", async () => {
    // 2026-12-21T09:30:00.000Z: the refund moment is stored, not the expiry.
    const refundedMs = Date.UTC(2026, 11, 21, 9, 30);
    const refund = makeDb();
    await new RevenueCatWebhookService(refund.ds).handleWebhook(
      body(
        purchase({
          type: "CANCELLATION",
          cancel_reason: "CUSTOMER_SUPPORT",
          event_timestamp_ms: refundedMs,
        }),
      ),
      secret,
    );
    // The event is dated, so it says first whose the grant is.
    const [ownerWrite, refundWrite] = refund.grantWrites();
    const refundedAt = new Date("2026-12-21T09:30:00.000Z");
    expect(ownerWrite?.params).toEqual([USER, "play", "GPA.1234-5678", refundedAt]);
    expect(refundWrite?.params.slice(4)).toEqual([
      refundedAt,
      null,
      1,
      refundedAt,
      true,
      refundedAt,
      "ended",
      "refunded",
    ]);
    expect(refundWrite?.sql).not.toContain('EXCLUDED."current_period_end" >');

    const expiry = makeDb();
    await new RevenueCatWebhookService(expiry.ds).handleWebhook(
      body(purchase({ type: "EXPIRATION" })),
      secret,
    );
    const expiryWrite = expiry.grantWrites()[0];
    expect(expiryWrite?.params.slice(4)).toEqual([
      new Date(EXPIRES_MS),
      null,
      1,
      null,
      false,
      null,
      "ended",
      "expired",
    ]);
    expect(expiryWrite?.sql).toContain('EXCLUDED."current_period_end" >');
  });

  it("TRANSFER moves store grants to a known target and does nothing for an unknown one", async () => {
    const transfer = purchase({
      type: "TRANSFER",
      transferred_from: ["user_old"],
      transferred_to: [USER],
    });
    const db = makeDb();
    await new RevenueCatWebhookService(db.ds).handleWebhook(body(transfer), secret);
    const writes = db.grantWrites();
    expect(writes).toHaveLength(1);
    expect(writes[0]?.sql).toContain('"source" = ANY($3::varchar[])');
    expect(writes[0]?.params).toEqual([USER, ["user_old"], ["play"], expect.any(Date)]);

    const unknown = makeDb({ knownUsers: [] });
    await new RevenueCatWebhookService(unknown.ds).handleWebhook(
      body({ ...transfer, id: `evt-${randHex()}` }),
      secret,
    );
    expect(unknown.grantWrites()).toEqual([]);
  });

  it("records a SANDBOX event and writes no grant unless REVENUECAT_ALLOW_SANDBOX is true", async () => {
    const off = makeDb();
    await new RevenueCatWebhookService(off.ds).handleWebhook(
      body(purchase({ environment: "SANDBOX" })),
      secret,
    );
    expect(off.grantWrites()).toEqual([]);
    expect(off.calls.some((c) => c.sql.includes('INSERT INTO "billing_events"'))).toBe(true);

    vi.stubEnv("REVENUECAT_ALLOW_SANDBOX", "true");
    const on = makeDb();
    await new RevenueCatWebhookService(on.ds).handleWebhook(
      body(purchase({ environment: "SANDBOX" })),
      secret,
    );
    expect(on.grantWrites()).toHaveLength(1);
    expect(on.grantWrites()[0]?.params[0]).toBe(USER);
  });

  it("writes a grant for a SANDBOX purchase by an account in REVENUECAT_SANDBOX_USER_IDS", async () => {
    vi.stubEnv("REVENUECAT_SANDBOX_USER_IDS", USER);
    const listed = makeDb();
    await new RevenueCatWebhookService(listed.ds).handleWebhook(
      body(purchase({ environment: "SANDBOX" })),
      secret,
    );
    expect(listed.grantWrites()[0]?.params[0]).toBe(USER);

    vi.stubEnv("REVENUECAT_SANDBOX_USER_IDS", `${USER}_other`);
    const unlisted = makeDb();
    await new RevenueCatWebhookService(unlisted.ds).handleWebhook(
      body(purchase({ environment: "SANDBOX" })),
      secret,
    );
    expect(unlisted.grantWrites()).toEqual([]);
  });

  it("an anonymous app user id grants to the first known alias, skipping unknown ones", async () => {
    const db = makeDb();
    await new RevenueCatWebhookService(db.ds).handleWebhook(
      body(
        purchase({
          app_user_id: "$RCAnonymousID:abc",
          original_app_user_id: "$RCAnonymousID:abc",
          aliases: ["user_rc_unknown", USER],
        }),
      ),
      secret,
    );
    const writes = db.grantWrites();
    expect(writes).toHaveLength(1);
    expect(writes[0]?.params[0]).toBe(USER);
  });

  it("REFUND_REVERSED reactivates only a refunded grant, to expiration_at_ms", async () => {
    const db = makeDb();
    await new RevenueCatWebhookService(db.ds).handleWebhook(
      body(purchase({ type: "REFUND_REVERSED", store: "APP_STORE" })),
      secret,
    );
    const [write, remembered] = db.grantWrites();
    expect(write?.sql).toContain(
      `NOT ("entitlement_grants"."ended_reason" IS DISTINCT FROM 'refunded')`,
    );
    expect(write?.params).toEqual([
      USER,
      "app_store",
      "annual",
      "GPA.1234-5678",
      new Date(EXPIRES_MS),
      null,
      1,
      expect.any(Date),
      true,
      null,
      "active",
      null,
    ]);
    // Kept too for a refund that has yet to arrive.
    expect(remembered?.sql).toContain('SET "refund_decided_at" = $1');
  });

  it("writes two people for the products for two, whatever happened to them", async () => {
    for (const type of ["INITIAL_PURCHASE", "REFUND_REVERSED", "EXPIRATION"]) {
      const db = makeDb();
      await new RevenueCatWebhookService(db.ds).handleWebhook(
        body(purchase({ type, store: "APP_STORE", product_id: "flump_plus_two_annual" })),
        secret,
      );
      const write = db.grantWrites()[0];
      expect(write?.params[2], type).toBe("annual");
      expect(write?.params[6], type).toBe(2);
    }
  });

  it("never logs the store transaction id", async () => {
    const log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => {});
    const warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => {});
    await new RevenueCatWebhookService(makeDb().ds).handleWebhook(body(purchase()), secret);
    await new RevenueCatWebhookService(makeDb({ knownUsers: [] }).ds).handleWebhook(
      body(purchase()),
      secret,
    );
    const lines = [...log.mock.calls, ...warn.mock.calls].map((c) => String(c[0]));
    expect(lines.some((l) => l.includes("revenuecat_webhook_grant_synced"))).toBe(true);
    expect(lines.some((l) => l.includes("revenuecat_webhook_unmatched"))).toBe(true);
    expect(lines.filter((l) => l.includes("GPA.1234-5678"))).toEqual([]);
  });
});
