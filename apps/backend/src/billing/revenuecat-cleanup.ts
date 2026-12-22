import { randomInt } from "node:crypto";
import { Inject, Injectable, Logger, Optional } from "@nestjs/common";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { safeErrorSummary } from "../common/log-safe";
import { parseRows } from "../common/parse-rows";
import { revenueCatWebhookAuth } from "./revenuecat";
import { REVENUECAT_CLIENT } from "./revenuecat.client";
import type { RevenueCatClient } from "./revenuecat.client";
import type { BillingQueryDb } from "./stripe.client";

const FIRST_DRAIN_DELAY_MS = 2 * 60 * 1000;
const FIRST_DRAIN_JITTER_MS = 60 * 1000;
const DRAIN_INTERVAL_MS = 5 * 60 * 1000;
export const REVENUECAT_DRAIN_LEASE_MS = 10 * 60 * 1000;
const DRAIN_BATCH = 100;

export interface RevenueCatDrainReport {
  /** RevenueCat took the request; the row stays until a later run hears the customer is gone. */
  requested: number;
  /** RevenueCat has no such customer: the row is removed. */
  gone: number;
  failed: number;
}

const LeasedCustomerRowSchema = z.object({
  app_user_id: z.string(),
  due_at: z.date(),
});
type LeasedCustomerRow = z.infer<typeof LeasedCustomerRowSchema>;

/** Whether any RevenueCat variable is set, so that people may have customers there. */
function revenueCatInUse(env: Record<string, string | undefined>): boolean {
  return (
    revenueCatWebhookAuth(env) !== null ||
    Boolean(env.REVENUECAT_SECRET_KEY?.trim()) ||
    Boolean(env.REVENUECAT_PROJECT_ID?.trim())
  );
}

/**
 * Queues an erased user's RevenueCat customer for deletion, in the caller's transaction. Every
 * erased user is queued, not only those with a store grant: the phone app gives RevenueCat the
 * Flump user id on "See plans" or "Restore purchases", bought or not, and Flump does not record whom.
 *
 * Does nothing where RevenueCat is not in use (none of its webhook and API variables is set):
 * nobody has a customer there, and the queue would keep erased people's ids for no reason.
 */
export async function queueRevenueCatDeletion(
  manager: Pick<BillingQueryDb, "query">,
  userId: string,
  env: Record<string, string | undefined> = process.env,
): Promise<void> {
  if (!revenueCatInUse(env)) {
    return;
  }
  await manager.query(
    `INSERT INTO "revenuecat_customer_deletions" ("app_user_id", "due_at")
     VALUES ($1, now())
     ON CONFLICT ("app_user_id") DO UPDATE
       SET "due_at" = LEAST("revenuecat_customer_deletions"."due_at", EXCLUDED."due_at")`,
    [userId],
  );
}

/**
 * Deletes the RevenueCat customers queued in `revenuecat_customer_deletions` when a user erases
 * their account. Mirrors `StripeCleanup`: leases rows with `FOR UPDATE SKIP LOCKED` and calls
 * RevenueCat outside any transaction.
 *
 * RevenueCat deletes some time after it accepts a request, and says to treat a later 404 as the
 * proof. So a row goes only on "gone": an accepted request stays leased and is asked again after
 * the lease, which also catches a customer that a phone still signed in made again meanwhile. One made after
 * that is found only by a later webhook event (`RevenueCatWebhookService`).
 */
@Injectable()
export class RevenueCatCleanup implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("RevenueCatCleanup");
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<RevenueCatDrainReport> | undefined;
  private stopped = false;

  constructor(
    @Inject(DataSource) private readonly dataSource: BillingQueryDb,
    @Optional()
    @Inject(REVENUECAT_CLIENT)
    private readonly revenueCat: RevenueCatClient | null = null,
  ) {}

  onApplicationBootstrap(): void {
    if (!this.revenueCat && revenueCatInUse(process.env)) {
      // The names of the variables only, never a value.
      this.logger.warn(
        "RevenueCat customers of deleted accounts are queued but not deleted: set REVENUECAT_SECRET_KEY and REVENUECAT_PROJECT_ID (docs/runbooks/revenuecat.md)",
      );
    }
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

  run(now?: Date): Promise<RevenueCatDrainReport> {
    if (this.stopped) {
      return Promise.resolve({ requested: 0, gone: 0, failed: 0 });
    }
    this.running ??= this.drain(now).finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  async drain(now: Date = new Date()): Promise<RevenueCatDrainReport> {
    const report: RevenueCatDrainReport = { requested: 0, gone: 0, failed: 0 };
    if (!this.revenueCat) {
      return report;
    }
    try {
      for (;;) {
        const rows = await this.lease(now);
        for (const row of rows) {
          // A shutdown does not wait for the rest of a batch: its leases run out and it is retried.
          if (this.stopped) {
            break;
          }
          report[await this.deleteOne(this.revenueCat, row)] += 1;
        }
        if (rows.length < DRAIN_BATCH || this.stopped) {
          break;
        }
      }
    } catch (error) {
      this.logger.warn(`revenuecat customer clean-up run failed: ${safeErrorSummary(error)}`);
    }
    if (report.requested > 0 || report.gone > 0 || report.failed > 0) {
      this.logger.log(
        `revenuecat_customers_requested=${report.requested} gone=${report.gone} failed=${report.failed}`,
      );
    }
    return report;
  }

  private async lease(now: Date): Promise<Array<LeasedCustomerRow>> {
    const leaseUntil = new Date(now.getTime() + REVENUECAT_DRAIN_LEASE_MS);
    const rows = await this.dataSource.query(
      `UPDATE "revenuecat_customer_deletions" AS d SET "due_at" = $2
       FROM (SELECT "app_user_id" FROM "revenuecat_customer_deletions" WHERE "due_at" <= $1
             ORDER BY "due_at" LIMIT ${DRAIN_BATCH} FOR UPDATE SKIP LOCKED) AS due
       WHERE d."app_user_id" = due."app_user_id"
       RETURNING d."app_user_id", d."due_at"`,
      [now, leaseUntil],
    );
    return parseRows("billing.revenuecat-cleanup-lease", LeasedCustomerRowSchema, rows);
  }

  private async deleteOne(
    revenueCat: RevenueCatClient,
    row: LeasedCustomerRow,
  ): Promise<keyof RevenueCatDrainReport> {
    try {
      const outcome = await revenueCat.deleteCustomer(row.app_user_id);
      if (outcome === "gone") {
        await this.dataSource.query(
          `DELETE FROM "revenuecat_customer_deletions" WHERE "app_user_id" = $1 AND "due_at" = $2`,
          [row.app_user_id, row.due_at],
        );
      }
      return outcome;
    } catch (error) {
      this.logger.warn(`revenuecat customer deletion failed: ${safeErrorSummary(error)}`);
      await this.dataSource
        .query(
          `UPDATE "revenuecat_customer_deletions" SET "attempts" = "attempts" + 1 WHERE "app_user_id" = $1`,
          [row.app_user_id],
        )
        .catch(() => undefined);
      return "failed";
    }
  }
}
