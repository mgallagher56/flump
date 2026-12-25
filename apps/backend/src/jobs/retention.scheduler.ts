import { randomInt } from "node:crypto";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { DataSource } from "typeorm";
import { RATE_LIMIT_BUCKETS_EXPIRED_POLICY } from "../security/retention-policies";
import {
  describeRetentionReport,
  discardConnection,
  purgeTable,
  RetentionLockNotReleasedError,
  runRetentionPurge,
} from "./retention";
import { RETENTION_POLICIES } from "./retention-policy";
import type { RetentionPolicy } from "./retention-policy";
import { runUmamiRetentionOnce } from "./umami-retention.run";

/** The first check waits this long after boot, plus up to a minute of jitter (D5 revised). */
export const FIRST_CHECK_DELAY_MS = 3 * 60 * 1000;
export const FIRST_CHECK_JITTER_MS = 60 * 1000;
/** Between checks. Each check sweeps expired request counters and runs the purge if it is due. */
export const CHECK_INTERVAL_MS = 15 * 60 * 1000;
/** A full purge is due once the last successful run is this old: daily. */
const RUN_EVERY_MS = 24 * 60 * 60 * 1000;

/** On unless RETENTION_SCHEDULE_ENABLED is false (the env schema allows only true or false). */
export function retentionScheduleEnabled(env: Record<string, string | undefined>): boolean {
  return env.RETENTION_SCHEDULE_ENABLED?.trim().toLowerCase() !== "false";
}

/**
 * Runs the retention purge inside the backend (ruling D5, revised 25 Nov 2026). Every instance
 * checks every 15 minutes, starting a few minutes after boot; the purge itself takes the advisory
 * lock and skips when another run holds it or a run succeeded within the last day, so any number
 * of instances, restarts and the optional cron command never run it twice. Each check uses one
 * dedicated connection from the pool, released at once. A failure is logged (error name only) and
 * retried at the next check; it never reaches the request path or stops the process.
 */
@Injectable()
export class RetentionScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("Retention");
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private stopped = false;
  /** When this instance last finished an Umami retention run (in memory: a restart runs it again). */
  private umamiLastSuccess: Date | undefined;

  constructor(
    private readonly dataSource: DataSource,
    @Inject(RETENTION_POLICIES) private readonly policies: ReadonlyArray<RetentionPolicy>,
  ) {}

  onApplicationBootstrap(): void {
    if (!retentionScheduleEnabled(process.env)) {
      this.logger.log("retention schedule off (RETENTION_SCHEDULE_ENABLED=false)");
    }
    // Scheduled even when off: the switch is read at each check, so turning it back on needs no
    // restart wherever the platform lets a variable change without one.
    this.schedule(FIRST_CHECK_DELAY_MS + randomInt(FIRST_CHECK_JITTER_MS));
  }

  async onModuleDestroy(): Promise<void> {
    this.stopped = true;
    if (this.timer) {
      clearTimeout(this.timer);
    }
    // Let a run in progress finish its batch and release its lock and connection.
    await this.running;
  }

  private schedule(delayMs: number): void {
    if (this.stopped) {
      return;
    }
    this.timer = setTimeout(() => {
      this.running = this.check().finally(() => {
        this.running = undefined;
        this.schedule(CHECK_INTERVAL_MS);
      });
    }, delayMs);
    // Never keeps the process alive on its own.
    this.timer.unref?.();
  }

  /** One check. Never throws. Public for tests. */
  async check(now: Date = new Date()): Promise<void> {
    if (this.stopped || !retentionScheduleEnabled(process.env)) {
      return;
    }
    const runner = this.dataSource.createQueryRunner();
    let leaked: Error | undefined;
    try {
      await runner.connect();
      // Its own try: a failed counter sweep must not stop the daily purge.
      await purgeTable(runner, RATE_LIMIT_BUCKETS_EXPIRED_POLICY, now).catch((error: unknown) => {
        const name = error instanceof Error ? error.name : "error";
        this.logger.warn(`retention counter sweep failed (${name})`);
      });
      const report = await runRetentionPurge(runner, now, this.policies, {
        trigger: "schedule",
        skipIfSucceededWithinMs: RUN_EVERY_MS,
      });
      // Skips are the normal case between daily runs (or another instance is running): not logged.
      if (!report.skipped) {
        for (const line of describeRetentionReport(report)) {
          this.logger.log(line);
        }
      }
    } catch (error) {
      if (error instanceof RetentionLockNotReleasedError) {
        leaked = error;
      }
      // The error name only: a database error can quote values from the statement.
      const name = error instanceof Error ? error.name : "error";
      this.logger.error(`retention run failed (${name}); retrying at the next check`);
    } finally {
      // A connection that may still hold the lock is closed, never pooled.
      const done = leaked ? discardConnection(runner, leaked) : runner.release();
      await done.catch(() => undefined);
    }
    await this.checkUmami(now);
  }

  /**
   * Umami's retention (umami-retention.ts), on its own clock so a failed Flump purge never stops
   * it, and the other way round. Daily per instance; extra runs from other instances or restarts
   * find nothing to delete. A failure is retried at the next check. Never throws.
   */
  private async checkUmami(now: Date): Promise<void> {
    if (this.umamiLastSuccess && now.getTime() - this.umamiLastSuccess.getTime() < RUN_EVERY_MS) {
      return;
    }
    try {
      const result = await runUmamiRetentionOnce(process.env, now);
      if (!result) {
        // UMAMI_DATABASE_URL unset: the job is off. Read at each check, like the schedule switch.
        return;
      }
      for (const line of result.lines) {
        this.logger.log(line);
      }
      if (result.report.unknownTables.length > 0) {
        this.logger.warn("umami retention found tables it does not know; see the runbook");
      }
      this.umamiLastSuccess = now;
    } catch (error) {
      // The error name only: a database error can quote values. UmamiSchemaChangedError means a
      // table the run must purge is missing (runbook: "Umami upgrades").
      const name = error instanceof Error ? error.name : "error";
      this.logger.error(`umami retention run failed (${name}); retrying at the next check`);
    }
  }
}
