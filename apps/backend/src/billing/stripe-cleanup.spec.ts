import { randomBytes } from "node:crypto";
import { describe, expect, it, vi } from "vite-plus/test";
import { STRIPE_DRAIN_LEASE_MS, StripeCleanup } from "./stripe-cleanup";

const randHex = () => randomBytes(6).toString("hex");

describe("StripeCleanup", () => {
  it("cancels non-canceled subscriptions, deletes the customer, then removes the queue row", async () => {
    const customerId = ["cus", randHex()].join("_");
    const subActive = ["sub", randHex()].join("_");
    const subCanceled = ["sub", randHex()].join("_");
    const now = new Date("2026-12-16T12:00:00.000Z");
    const leaseUntil = new Date(now.getTime() + STRIPE_DRAIN_LEASE_MS);

    const calls: Array<string> = [];
    const query = vi.fn(
      async (sql: string): Promise<ReadonlyArray<object> | [ReadonlyArray<object>, number]> => {
        if (sql.startsWith("UPDATE")) {
          return [[{ stripe_customer_id: customerId, due_at: leaseUntil }], 1];
        }
        calls.push("db_delete");
        return [[], 1];
      },
    );
    const stripe = {
      listCustomerSubscriptions: vi.fn(async () => {
        calls.push("list_subs");
        return [
          { id: subActive, status: "active" },
          { id: subCanceled, status: "canceled" },
        ];
      }),
      cancelSubscription: vi.fn(async (id: string) => {
        calls.push(`cancel:${id}`);
      }),
      deleteCustomer: vi.fn(async (id: string) => {
        calls.push(`delete:${id}`);
      }),
    };

    const cleanup = new StripeCleanup({ query }, stripe);
    const report = await cleanup.drain(now);
    expect(report).toEqual({ deleted: 1, failed: 0 });
    expect(calls).toEqual([
      "list_subs",
      `cancel:${subActive}`,
      `delete:${customerId}`,
      "db_delete",
    ]);
    expect(query).toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM "stripe_customer_deletions"'),
      [customerId, leaseUntil],
    );
  });

  it("increments attempts and keeps the queue row when Stripe throws", async () => {
    const customerId = ["cus", randHex()].join("_");
    const now = new Date("2026-12-16T12:00:00.000Z");
    const leaseUntil = new Date(now.getTime() + STRIPE_DRAIN_LEASE_MS);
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

    const cleanup = new StripeCleanup({ query }, stripe);
    const report = await cleanup.drain(now);
    expect(report).toEqual({ deleted: 0, failed: 1 });
    expect(query).not.toHaveBeenCalledWith(
      expect.stringContaining('DELETE FROM "stripe_customer_deletions"'),
      expect.anything(),
    );
    expect(query).toHaveBeenCalledWith(expect.stringContaining('SET "attempts" = "attempts" + 1'), [
      customerId,
    ]);
  });

  it("does nothing when Stripe is not configured", async () => {
    const query = vi.fn();
    const cleanup = new StripeCleanup({ query }, null);
    expect(await cleanup.drain()).toEqual({ deleted: 0, failed: 0 });
    expect(query).not.toHaveBeenCalled();
  });
});
