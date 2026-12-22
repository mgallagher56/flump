import { randomBytes } from "node:crypto";
import { Logger } from "@nestjs/common";
import { afterEach, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import {
  queueRevenueCatDeletion,
  REVENUECAT_DRAIN_LEASE_MS,
  RevenueCatCleanup,
} from "./revenuecat-cleanup";
import { RevenueCatApiError } from "./revenuecat.client";
import type { RevenueCatDeletion } from "./revenuecat.client";

const USER = ["user", "rc", "erased"].join("_");
const NOW = new Date("2026-12-22T12:00:00.000Z");
// Hand-worked: a 10-minute lease from 12:00:00Z ends at 12:10:00Z.
const LEASE_UNTIL = new Date("2026-12-22T12:10:00.000Z");

type Rows = ReadonlyArray<object> | [ReadonlyArray<object>, number];

/** A queue whose leases answer `batches` in turn, then nothing. */
function fakeQueue(...batches: Array<Array<string>>) {
  const query = vi.fn(async (sql: string, _params?: Array<unknown>): Promise<Rows> => {
    if (sql.includes("RETURNING")) {
      const ids = batches.shift() ?? [];
      return [ids.map((id) => ({ app_user_id: id, due_at: LEASE_UNTIL })), ids.length];
    }
    return [[], 1];
  });
  const sent = (part: string) =>
    query.mock.calls.filter(([sql]) => sql.includes(part)).map(([, params]) => params);
  return {
    query,
    leases: () => sent("RETURNING"),
    removed: () => sent('DELETE FROM "revenuecat_customer_deletions"'),
    attempts: () => sent('"attempts" + 1'),
  };
}

const answering = (outcome: RevenueCatDeletion) => ({
  deleteCustomer: vi.fn(async (_id: string) => outcome),
});

describe("queueRevenueCatDeletion", () => {
  const secretKey = ["sk", randomBytes(6).toString("hex")].join("_");

  it("queues the user id when any RevenueCat variable is set, even half of the API's pair", async () => {
    for (const env of [
      { REVENUECAT_WEBHOOK_AUTH: "Bearer x" },
      { REVENUECAT_SECRET_KEY: secretKey },
      { REVENUECAT_PROJECT_ID: "proj1a2b" },
    ]) {
      const query = vi.fn(async (_sql: string, _params?: Array<unknown>): Promise<Rows> => []);
      await queueRevenueCatDeletion({ query }, USER, env);
      expect(query).toHaveBeenCalledTimes(1);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('INSERT INTO "revenuecat_customer_deletions"'),
        [USER],
      );
    }
  });

  it("keeps no id of an erased user where RevenueCat is not in use", async () => {
    const query = vi.fn(async (): Promise<Rows> => []);
    await queueRevenueCatDeletion({ query }, USER, {});
    await queueRevenueCatDeletion({ query }, USER, {
      REVENUECAT_SECRET_KEY: " ",
      REVENUECAT_PROJECT_ID: " ",
    });
    expect(query).not.toHaveBeenCalled();
  });
});

describe("RevenueCatCleanup", () => {
  let log: ReturnType<typeof vi.spyOn>;
  let warn: ReturnType<typeof vi.spyOn>;

  beforeEach(() => {
    log = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    warn = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllEnvs();
    vi.restoreAllMocks();
  });

  it("keeps the row under a 10-minute lease after RevenueCat accepts the request", async () => {
    expect(REVENUECAT_DRAIN_LEASE_MS).toBe(600_000);
    const queue = fakeQueue([USER]);
    const client = answering("requested");
    const report = await new RevenueCatCleanup(queue, client).drain(NOW);
    expect(report).toEqual({ requested: 1, gone: 0, failed: 0 });
    expect(client.deleteCustomer.mock.calls).toEqual([[USER]]);
    expect(queue.leases()).toEqual([[NOW, LEASE_UNTIL]]);
    expect(queue.removed()).toEqual([]);
    expect(queue.attempts()).toEqual([]);
    expect(log).toHaveBeenCalledWith("revenuecat_customers_requested=1 gone=0 failed=0");
  });

  it("removes the leased row once RevenueCat has no such customer", async () => {
    const queue = fakeQueue([USER]);
    const report = await new RevenueCatCleanup(queue, answering("gone")).drain(NOW);
    expect(report).toEqual({ requested: 0, gone: 1, failed: 0 });
    // Only the row as leased: one queued again meanwhile has another due time and stays.
    expect(queue.removed()).toEqual([[USER, LEASE_UNTIL]]);
    expect(log).toHaveBeenCalledWith("revenuecat_customers_requested=0 gone=1 failed=0");
  });

  it("keeps the row, counts the try and carries on to the next when a deletion fails", async () => {
    const queue = fakeQueue([USER, "user_next"]);
    const client = {
      deleteCustomer: vi.fn(async (id: string): Promise<RevenueCatDeletion> => {
        if (id === USER) {
          throw new RevenueCatApiError("customer deletion refused", 429);
        }
        return "gone";
      }),
    };
    const report = await new RevenueCatCleanup(queue, client).drain(NOW);
    expect(report).toEqual({ requested: 0, gone: 1, failed: 1 });
    expect(queue.attempts()).toEqual([[USER]]);
    expect(log).toHaveBeenCalledWith("revenuecat_customers_requested=0 gone=1 failed=1");
    expect(queue.removed()).toEqual([["user_next", LEASE_UNTIL]]);
    expect(warn).toHaveBeenCalledWith(
      "revenuecat customer deletion failed: RevenueCatApiError (customer deletion refused) status=429",
    );
    expect(JSON.stringify([...warn.mock.calls, ...log.mock.calls])).not.toContain(USER);
  });

  it("leases again after a full batch of 100 and stops after a shorter one", async () => {
    const full = Array.from({ length: 100 }, (_, i) => `user_${i}`);
    const queue = fakeQueue(full, ["user_last"]);
    const report = await new RevenueCatCleanup(queue, answering("gone")).drain(NOW);
    expect(report).toEqual({ requested: 0, gone: 101, failed: 0 });
    expect(queue.leases()).toHaveLength(2);
  });

  it("leaves the queue alone without the API settings, and warns at boot only when customers exist", () => {
    vi.useFakeTimers();
    const queue = fakeQueue([USER]);
    vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", "");
    vi.stubEnv("REVENUECAT_SECRET_KEY", "");
    vi.stubEnv("REVENUECAT_PROJECT_ID", "");
    const unused = new RevenueCatCleanup(queue, null);
    unused.onApplicationBootstrap();
    expect(warn).not.toHaveBeenCalled();

    vi.stubEnv("REVENUECAT_WEBHOOK_AUTH", "Bearer x");
    new RevenueCatCleanup(queue, answering("gone")).onApplicationBootstrap();
    expect(warn).not.toHaveBeenCalled();
    new RevenueCatCleanup(queue, null).onApplicationBootstrap();
    expect(warn).toHaveBeenCalledTimes(1);
    expect(warn).toHaveBeenCalledWith(
      expect.stringContaining("set REVENUECAT_SECRET_KEY and REVENUECAT_PROJECT_ID"),
    );
    return expect(unused.drain(NOW))
      .resolves.toEqual({ requested: 0, gone: 0, failed: 0 })
      .then(() => expect(queue.query).not.toHaveBeenCalled());
  });

  it("runs 2 to 3 minutes after boot and every 5 minutes, shares a run, and stops on destroy", async () => {
    vi.useFakeTimers();
    const queue = fakeQueue();
    const cleanup = new RevenueCatCleanup(queue, answering("gone"));
    cleanup.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(119_999);
    expect(queue.leases()).toHaveLength(0);
    // The first run is due by 3 minutes; the next is 5 minutes after it, so not before 7 minutes.
    await vi.advanceTimersByTimeAsync(60_001);
    expect(queue.leases()).toHaveLength(1);
    await vi.advanceTimersByTimeAsync(300_000);
    expect(queue.leases()).toHaveLength(2);

    cleanup.kick();
    expect(queue.leases()).toHaveLength(3);
    const shared = cleanup.run();
    expect(cleanup.run()).toBe(shared);
    await shared;
    expect(queue.leases()).toHaveLength(3);

    expect(vi.getTimerCount()).toBe(1);
    await cleanup.onModuleDestroy();
    expect(vi.getTimerCount()).toBe(0);
    await vi.advanceTimersByTimeAsync(600_000);
    expect(await cleanup.run()).toEqual({ requested: 0, gone: 0, failed: 0 });
    expect(queue.leases()).toHaveLength(3);
    expect(log).not.toHaveBeenCalled();
  });

  it("stops after the customer in hand on shutdown, and schedules nothing more", async () => {
    vi.useFakeTimers();
    const queue = fakeQueue([USER, "user_next"]);
    const settle: Array<(outcome: RevenueCatDeletion) => void> = [];
    const client = {
      deleteCustomer: vi.fn(
        (_id: string) =>
          new Promise<RevenueCatDeletion>((resolve) => {
            settle.push(resolve);
          }),
      ),
    };
    const cleanup = new RevenueCatCleanup(queue, client);
    cleanup.onApplicationBootstrap();
    await vi.advanceTimersByTimeAsync(180_000);
    expect(client.deleteCustomer.mock.calls).toEqual([[USER]]);
    const closed = cleanup.onModuleDestroy();
    settle[0]?.("gone");
    await closed;
    await vi.advanceTimersByTimeAsync(0);
    expect(client.deleteCustomer).toHaveBeenCalledTimes(1);
    expect(queue.removed()).toEqual([[USER, LEASE_UNTIL]]);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("reports nothing done when the queue cannot be read", async () => {
    const query = vi.fn(async (): Promise<Rows> => {
      throw new Error("db down");
    });
    const report = await new RevenueCatCleanup({ query }, answering("gone")).drain(NOW);
    expect(report).toEqual({ requested: 0, gone: 0, failed: 0 });
    expect(warn).toHaveBeenCalledWith("revenuecat customer clean-up run failed: Error (db down)");
  });
});
