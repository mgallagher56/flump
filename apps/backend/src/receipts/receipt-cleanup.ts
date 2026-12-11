import { randomInt } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { DataSource } from "typeorm";
import { safeErrorSummary } from "../common/log-safe";
import { RECEIPT_KEY_PATTERN, RECEIPT_OBJECT_STORE } from "./receipt-object-store";
import type { ReceiptObjectStore } from "./receipt-object-store";

/** The first run waits this long after boot, plus up to a minute of jitter. */
const FIRST_DRAIN_DELAY_MS = 2 * 60 * 1000;
const FIRST_DRAIN_JITTER_MS = 60 * 1000;
/** Between scheduled runs. */
const DRAIN_INTERVAL_MS = 5 * 60 * 1000;
/** A run leases the rows it takes for this long; a failed deletion is retried after it. */
export const DRAIN_LEASE_MS = 10 * 60 * 1000;
/** Rows one run takes at most. */
const DRAIN_BATCH = 100;

export interface DrainReport {
  deleted: number;
  failed: number;
}

interface LeasedRow {
  object_key: string;
  due_at: Date;
}

/**
 * Deletes the receipt objects queued in `receipt_object_deletions` (the durable clean-up): on a
 * schedule on every instance, and straight after an account erasure (`kick`). Each run leases its
 * rows in one statement (FOR UPDATE SKIP LOCKED), so instances never take the same row; then for
 * each row it deletes the object, and the row only once the object is gone. A failure leaves the
 * row to be tried again when its lease runs out. Single statements only, outside any transaction,
 * so nothing is held open while the bucket answers.
 */
@Injectable()
export class ReceiptCleanup implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("ReceiptCleanup");
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<DrainReport> | undefined;
  private stopped = false;

  constructor(
    // Single statements only, so the one method it uses is all it takes.
    @Inject(DataSource) private readonly dataSource: Pick<DataSource, "query">,
    @Inject(RECEIPT_OBJECT_STORE) private readonly store: ReceiptObjectStore,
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

  /**
   * Starts a run now unless one is going (an erasure calls this after its commit). Never throws
   * and never waits: whatever this run misses, the schedule takes.
   */
  kick(): void {
    void this.run();
  }

  /** One run, or the one already going. Never throws. */
  run(now?: Date): Promise<DrainReport> {
    if (this.stopped) {
      return Promise.resolve({ deleted: 0, failed: 0 });
    }
    this.running ??= this.drain(now).finally(() => {
      this.running = undefined;
    });
    return this.running;
  }

  /** Deletes the due objects, a batch at a time, until none is due. Public for tests. */
  async drain(now: Date = new Date()): Promise<DrainReport> {
    const report: DrainReport = { deleted: 0, failed: 0 };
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
      this.logger.warn(`receipt clean-up run failed: ${safeErrorSummary(error)}`);
    }
    if (report.deleted > 0 || report.failed > 0) {
      this.logger.log(`receipt_objects_deleted=${report.deleted} failed=${report.failed}`);
    }
    return report;
  }

  private async lease(now: Date): Promise<Array<LeasedRow>> {
    const leaseUntil = new Date(now.getTime() + DRAIN_LEASE_MS);
    // TypeORM answers an UPDATE ... RETURNING on Postgres with [rows, affected count].
    const [rows] = await this.dataSource.query<[Array<LeasedRow>, number]>(
      `UPDATE "receipt_object_deletions" AS d SET "due_at" = $2
       FROM (SELECT "object_key" FROM "receipt_object_deletions" WHERE "due_at" <= $1
             ORDER BY "due_at" LIMIT ${DRAIN_BATCH} FOR UPDATE SKIP LOCKED) AS due
       WHERE d."object_key" = due."object_key"
       RETURNING d."object_key", d."due_at"`,
      [now, leaseUntil],
    );
    return rows;
  }

  private async deleteOne(row: LeasedRow): Promise<boolean> {
    try {
      // A key the queue could never have written is dropped without a bucket call.
      if (RECEIPT_KEY_PATTERN.test(row.object_key)) {
        await this.store.delete(row.object_key);
      }
      // Only while the lease is still ours: a row a trigger brought forward meanwhile stays, and
      // the next run deletes the (already missing) object again, which succeeds.
      await this.dataSource.query(
        `DELETE FROM "receipt_object_deletions" WHERE "object_key" = $1 AND "due_at" = $2`,
        [row.object_key, row.due_at],
      );
      return true;
    } catch (error) {
      this.logger.warn(`receipt object deletion failed: ${safeErrorSummary(error)}`);
      await this.dataSource
        .query(
          `UPDATE "receipt_object_deletions" SET "attempts" = "attempts" + 1 WHERE "object_key" = $1`,
          [row.object_key],
        )
        .catch(() => undefined);
      return false;
    }
  }
}
