import { randomInt } from "node:crypto";
import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { safeErrorSummary } from "../common/log-safe";
import { parseRows } from "../common/parse-rows";
import { BILLING_STRIPE_CLIENT } from "./stripe.client";
import type { BillingQueryDb, BillingStripeClient } from "./stripe.client";

const FIRST_DRAIN_DELAY_MS = 2 * 60 * 1000;
const FIRST_DRAIN_JITTER_MS = 60 * 1000;
const DRAIN_INTERVAL_MS = 5 * 60 * 1000;
export const STRIPE_DRAIN_LEASE_MS = 10 * 60 * 1000;
const DRAIN_BATCH = 100;

export interface StripeDrainReport {
  deleted: number;
  failed: number;
}

const LeasedCustomerRowSchema = z.object({
  stripe_customer_id: z.string(),
  due_at: z.date(),
});
type LeasedCustomerRow = z.infer<typeof LeasedCustomerRowSchema>;

/**
 * Cancels Stripe subscriptions immediately and deletes Stripe customers queued in
 * `stripe_customer_deletions` when a user erases their account. Mirrors `ReceiptCleanup`:
 * leases rows with `FOR UPDATE SKIP LOCKED`, calls Stripe outside any transaction, and removes
 * each queue row only once Stripe deletion finishes.
 */
@Injectable()
export class StripeCleanup implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("StripeCleanup");
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<StripeDrainReport> | undefined;
  private stopped = false;

  constructor(
    @Inject(DataSource) private readonly dataSource: BillingQueryDb,
    @Optional()
    @Inject(BILLING_STRIPE_CLIENT)
    private readonly stripe: Pick<
      BillingStripeClient,
      "listCustomerSubscriptions" | "cancelSubscription" | "deleteCustomer"
    > | null = null,
  ) {}

  onApplicationBootstrap(): void {
    this.schedule(FIRST_DRAIN_DELAY_MS + randomInt(FIRST_DRAIN_JITTER_MS));
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
    }
    await this.running;
  }

  private schedule(delayMs: number): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      void this.run().finally(() => this.schedule(DRAIN_INTERVAL_MS));
    }, delayMs);
    this.timer.unref?.();
  }

  /** Starts a drain run immediately after account erasure commits. Never throws. */
  kick(): void {
    void this.run();
  }

  run(now?: Date): Promise<StripeDrainReport> {
    if (this.stopped) {
      return Promise.resolve({ deleted: 0, failed: 0 });
    }
    this.running ??= this.drain(now).finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  async drain(now: Date = new Date()): Promise<StripeDrainReport> {
    const report: StripeDrainReport = { deleted: 0, failed: 0 };
    if (!this.stripe) {
      return report;
    }
    try {
      for (;;) {
        const rows = await this.lease(now);
        for (const row of rows) {
          if (await this.deleteOne(row)) {
            report.deleted += 1;
          } else {
            report.failed += 1;
          }
        }
        if (rows.length < DRAIN_BATCH || this.stopped) {
          break;
        }
      }
    } catch (error) {
      this.logger.warn(`stripe customer clean-up run failed: ${safeErrorSummary(error)}`);
    }
    if (report.deleted > 0 || report.failed > 0) {
      this.logger.log(`stripe_customers_deleted=${report.deleted} failed=${report.failed}`);
    }
    return report;
  }

  private async lease(now: Date): Promise<Array<LeasedCustomerRow>> {
    const leaseUntil = new Date(now.getTime() + STRIPE_DRAIN_LEASE_MS);
    const raw = await this.dataSource.query(
      `UPDATE "stripe_customer_deletions" AS d SET "due_at" = $2
       FROM (SELECT "stripe_customer_id" FROM "stripe_customer_deletions" WHERE "due_at" <= $1
             ORDER BY "due_at" LIMIT ${DRAIN_BATCH} FOR UPDATE SKIP LOCKED) AS due
       WHERE d."stripe_customer_id" = due."stripe_customer_id"
       RETURNING d."stripe_customer_id", d."due_at"`,
      [now, leaseUntil],
    );
    const first = raw[0];
    const rowsRaw = Array.isArray(first) ? first : raw;
    return parseRows("billing.stripe-cleanup-lease", LeasedCustomerRowSchema, rowsRaw);
  }

  private async deleteOne(row: LeasedCustomerRow): Promise<boolean> {
    const stripe = this.stripe;
    if (!stripe) {
      return false;
    }
    try {
      const subscriptions = await stripe.listCustomerSubscriptions(row.stripe_customer_id);
      for (const sub of subscriptions) {
        if (sub.status !== "canceled") {
          await stripe.cancelSubscription(sub.id);
        }
      }
      await stripe.deleteCustomer(row.stripe_customer_id);
      await this.dataSource.query(
        `DELETE FROM "stripe_customer_deletions" WHERE "stripe_customer_id" = $1 AND "due_at" = $2`,
        [row.stripe_customer_id, row.due_at],
      );
      return true;
    } catch (error) {
      this.logger.warn(`stripe customer deletion failed: ${safeErrorSummary(error)}`);
      await this.dataSource
        .query(
          `UPDATE "stripe_customer_deletions" SET "attempts" = "attempts" + 1 WHERE "stripe_customer_id" = $1`,
          [row.stripe_customer_id],
        )
        .catch(() => undefined);
      return false;
    }
  }
}
