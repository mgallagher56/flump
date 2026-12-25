import { randomBytes } from "node:crypto";
import { Logger } from "@nestjs/common";
import { describe, expect, it, vi } from "vite-plus/test";
import { STRIPE_DRAIN_LEASE_MS, StripeCleanup } from "./stripe-cleanup";

const randHex = () => randomBytes(6).toString("hex");
const makeCleanupBatch = (n: number, prefix: string) =>
  Array.from({ length: n }, (_, i) => ({
    stripe_customer_id: `${prefix}_${i}`,
    due_at: new Date("2026-12-16T12:00:00.000Z"),
  }));

describe("StripeCleanup", () => {
  it("cancels non-canceled subscriptions, deletes the customer, then removes the queue row with 10-minute lease", async () => {
    const customerId = ["cus", randHex()].join("_");
    const subActive = ["sub", randHex()].join("_");
    const subCanceled = ["sub", randHex()].join("_");
    const now = new Date("2026-12-16T12:00:00.000Z");
    // Hand-worked: 10 minutes = 10 * 60 * 1000 = 600_000 ms; 12:00:00Z + 10 min = 12:10:00Z.
    const expectedLeaseUntil = new Date("2026-12-16T12:10:00.000Z");
    expect(STRIPE_DRAIN_LEASE_MS).toBe(600_000);
    const logSpy = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);

    const calls: Array<string> = [];
    const query = vi.fn(
      async (sql: string): Promise<ReadonlyArray<object> | [ReadonlyArray<object>, number]> => {
        if (sql.startsWith("UPDATE")) {
          return [[{ stripe_customer_id: customerId, due_at: expectedLeaseUntil }], 1];
        }
        calls.push("db_delete");
        return [[], 1];
      },
    );
    const stripe = {
      listCustomerSubscriptions: vi.fn(async () => {
        calls.push("list_subs");
        return [
          { id: subActive, status: "active", isEnding: false },
          { id: subCanceled, status: "canceled", isEnding: false },
        ];
      }),
      cancelSubscription: vi.fn(async (id: string) => {
        calls.push(`cancel:${id}`);
      }),
      deleteCustomer: vi.fn(async (id: string) => {
        calls.push(`delete:${id}`);
      }),
    };

    try {
      const cleanup = new StripeCleanup({ query }, stripe);
      const report = await cleanup.drain(now);
      expect(report).toEqual({ deleted: 1, failed: 0 });
      expect(calls).toEqual([
        "list_subs",
        `cancel:${subActive}`,
        `delete:${customerId}`,
        "db_delete",
      ]);
      expect(query).toHaveBeenCalledWith(expect.stringContaining("RETURNING"), [
        now,
        expectedLeaseUntil,
      ]);
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM "stripe_customer_deletions"'),
        [customerId, expectedLeaseUntil],
      );
      expect(logSpy).toHaveBeenCalledWith("stripe_customers_deleted=1 failed=0");
    } finally {
      logSpy.mockRestore();
    }
  });

  it("increments attempts, logs summary and warning, and keeps the queue row when Stripe throws", async () => {
    const customerId = ["cus", randHex()].join("_");
    const now = new Date("2026-12-16T12:00:00.000Z");
    const leaseUntil = new Date("2026-12-16T12:10:00.000Z");
    const logSpy = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const query = vi.fn(
      async (sql: string): Promise<ReadonlyArray<object> | [ReadonlyArray<object>, number]> => {
        if (sql.includes("RETURNING")) {
          return [[{ stripe_customer_id: customerId, due_at: leaseUntil }], 1];
        }
        return [[], 1];
      },
    );
    const stripe = {
      listCustomerSubscriptions: vi.fn(async () => []),
      cancelSubscription: vi.fn(async () => undefined),
      deleteCustomer: vi.fn(async () => {
        throw new Error("stripe unavailable");
      }),
    };

    try {
      const cleanup = new StripeCleanup({ query }, stripe);
      const report = await cleanup.drain(now);
      expect(report).toEqual({ deleted: 0, failed: 1 });
      expect(query).not.toHaveBeenCalledWith(
        expect.stringContaining('DELETE FROM "stripe_customer_deletions"'),
        expect.anything(),
      );
      expect(query).toHaveBeenCalledWith(
        expect.stringContaining('SET "attempts" = "attempts" + 1'),
        [customerId],
      );
      expect(logSpy).toHaveBeenCalledWith("stripe_customers_deleted=0 failed=1");
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("stripe unavailable"));
    } finally {
      logSpy.mockRestore();
      warnSpy.mockRestore();
    }
  });

  it("does nothing when Stripe is not configured", async () => {
    const query = vi.fn();
    const cleanup = new StripeCleanup({ query }, null);
    expect(await cleanup.drain()).toEqual({ deleted: 0, failed: 0 });
    expect(query).not.toHaveBeenCalled();
  });

  it("coalesces concurrent run calls, respects timer cadence, catches lease errors, and stops cleanly on module destroy", async () => {
    vi.useFakeTimers();
    const logSpy = vi.spyOn(Logger.prototype, "log").mockImplementation(() => undefined);
    const warnSpy = vi.spyOn(Logger.prototype, "warn").mockImplementation(() => undefined);
    const clearSpy = vi.spyOn(globalThis, "clearTimeout");
    const setTimeoutSpy = vi.spyOn(globalThis, "setTimeout");
    try {
      let releaseLease!: () => void;
      const query = vi.fn(
        () =>
          new Promise<[ReadonlyArray<object>, number]>((resolve) => {
            releaseLease = () => resolve([[], 0]);
          }),
      );
      const stripe = {
        listCustomerSubscriptions: vi.fn(async () => []),
        cancelSubscription: vi.fn(async () => undefined),
        deleteCustomer: vi.fn(async () => undefined),
      };
      const cleanup = new StripeCleanup({ query }, stripe);
      cleanup.onApplicationBootstrap();
      // Initial delay is 2 min + [0..60s) jitter: must not fire before 120_000 ms
      await vi.advanceTimersByTimeAsync(119_999);
      expect(query).not.toHaveBeenCalled();
      // Fires by 180_000 ms and schedules recurring 5-minute interval
      await vi.advanceTimersByTimeAsync(60_001);
      expect(query).toHaveBeenCalledTimes(1);
      expect(logSpy).not.toHaveBeenCalled();
      releaseLease();
      await vi.advanceTimersByTimeAsync(0);
      query.mockClear();

      // Recurring interval is 5 min (300_000 ms): not before 299_999 ms, fires at 300_000 ms
      await vi.advanceTimersByTimeAsync(299_999);
      expect(query).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(1);
      expect(query).toHaveBeenCalledTimes(1);
      releaseLease();
      await vi.advanceTimersByTimeAsync(0);
      query.mockClear();

      // kick() triggers drain immediately
      cleanup.kick();
      expect(query).toHaveBeenCalledTimes(1);
      releaseLease();
      await vi.advanceTimersByTimeAsync(0);
      query.mockClear();

      const r1 = cleanup.run();
      const r2 = cleanup.run();
      expect(r1).toBe(r2);
      releaseLease();
      expect(await r1).toEqual({ deleted: 0, failed: 0 });
      expect(query).toHaveBeenCalledTimes(1);
      expect(logSpy).not.toHaveBeenCalled();

      // Lease DB failure is caught and logged, returning 0/0
      query.mockRejectedValueOnce(new Error("db down"));
      expect(await cleanup.drain()).toEqual({ deleted: 0, failed: 0 });
      expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining("db down"));

      // After onModuleDestroy with pending timer, timer is cleared and run() resolves without querying
      clearSpy.mockClear();
      await cleanup.onModuleDestroy();
      expect(clearSpy).toHaveBeenCalledTimes(1);
      await vi.advanceTimersByTimeAsync(5 * 60 * 1000);
      expect(await cleanup.run()).toEqual({ deleted: 0, failed: 0 });
      expect(query).toHaveBeenCalledTimes(2);

      // onModuleDestroy without any timer does not call clearTimeout
      clearSpy.mockClear();
      const idleCleanup = new StripeCleanup({ query }, stripe);
      await idleCleanup.onModuleDestroy();
      expect(clearSpy).not.toHaveBeenCalled();

      // onModuleDestroy while a drain is in flight awaits completion and does not schedule another timer
      const flightCleanup = new StripeCleanup({ query }, stripe);
      query.mockClear();
      flightCleanup.onApplicationBootstrap();
      await vi.advanceTimersByTimeAsync(3 * 60 * 1000);
      expect(query).toHaveBeenCalledTimes(1);
      setTimeoutSpy.mockClear();
      const destroyPromise = flightCleanup.onModuleDestroy();
      releaseLease();
      await destroyPromise;
      expect(setTimeoutSpy).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
      expect(query).toHaveBeenCalledTimes(1);
    } finally {
      setTimeoutSpy.mockRestore();
      clearSpy.mockRestore();
      logSpy.mockRestore();
      warnSpy.mockRestore();
      vi.useRealTimers();
    }
  });

  it("loops across batches of 100 rows and stops once fewer than 100 return", async () => {
    let leaseCall = 0;
    const query = vi.fn(
      async (sql: string): Promise<ReadonlyArray<object> | [ReadonlyArray<object>, number]> => {
        if (sql.includes("RETURNING")) {
          leaseCall += 1;
          return [
            makeCleanupBatch(leaseCall === 1 ? 100 : 1, leaseCall === 1 ? "cus_a" : "cus_b"),
            1,
          ];
        }
        return [[], 1];
      },
    );
    const stripe = {
      listCustomerSubscriptions: vi.fn(async () => []),
      cancelSubscription: vi.fn(async () => undefined),
      deleteCustomer: vi.fn(async () => undefined),
    };
    const cleanup = new StripeCleanup({ query }, stripe);
    const report = await cleanup.drain(new Date("2026-12-16T12:00:00.000Z"));
    expect(report).toEqual({ deleted: 101, failed: 0 });
    expect(leaseCall).toBe(2);
  });
});
