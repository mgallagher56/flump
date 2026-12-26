import { randomInt } from "node:crypto";
import { getUkClockHour } from "@flump/format";
import { Logger } from "@nestjs/common";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { z } from "zod";
import { parseRows } from "../common/parse-rows";
import { MailError } from "./mailer";

/** The first check waits this long after boot, plus up to a minute of jitter (as retention's). */
const FIRST_CHECK_DELAY_MS = 4 * 60 * 1000;
const FIRST_CHECK_JITTER_MS = 60 * 1000;
/** Between checks. */
const CHECK_INTERVAL_MS = 15 * 60 * 1000;

/** Emails go out from 09:00 up to 20:00 on the London clock, never at night. */
const SEND_FROM_HOUR = 9;
const SEND_UNTIL_HOUR = 20;

/** Whether an instant falls in the sending window (09:00 to 19:59 London). */
export function inSendingWindow(now: Date): boolean {
  const hour = getUkClockHour(now);
  return hour >= SEND_FROM_HOUR && hour < SEND_UNTIL_HOUR;
}

const LockRow = z.object({ locked: z.boolean() });

/**
 * The part of the DataSource a check uses: one dedicated connection for the session advisory lock.
 * Narrow so the tests can hand in a plain fake.
 */
export interface LockConnections {
  createQueryRunner(): {
    connect(): Promise<void>;
    release(): Promise<void>;
    /** Rows as pg answers them; each read is parsed with `parseRows`. */
    query(sql: string, params?: Array<number>): Promise<ReadonlyArray<object>>;
  };
}

export interface MailRunReport {
  sent: number;
  noAddress: number;
  addressRejected: number;
  /** Sends left open to retry: a busy provider, a failed lookup or a failed claim. */
  failed: number;
  /** Error kinds seen, for the log (MailError kinds or error names). */
  errorKinds: Array<string>;
  /** The provider refused the send itself (a bad key, a domain not verified): the run stopped. */
  stopped: "mail_rejected" | "rate_limited" | null;
}

export function emptyMailRunReport(): MailRunReport {
  return { sent: 0, noAddress: 0, addressRejected: 0, failed: 0, errorKinds: [], stopped: null };
}

export type MailOutcome =
  | "sent"
  | "skipped"
  | "no_address"
  | "address_rejected"
  | "failed"
  | "rate_limited"
  | "refused";

/** Counts an outcome in the report; "stop" when the provider says to stop the run. */
export function tally(report: MailRunReport, outcome: MailOutcome): "next" | "stop" {
  switch (outcome) {
    case "skipped":
      return "next";
    case "sent":
      report.sent += 1;
      return "next";
    case "no_address":
      report.noAddress += 1;
      return "next";
    case "address_rejected":
      report.addressRejected += 1;
      return "next";
    case "failed":
      report.failed += 1;
      return "next";
    case "rate_limited":
    case "refused":
      // Slow down, or every send would be refused: stop; the claim stays open for later.
      report.failed += 1;
      report.stopped = outcome === "refused" ? "mail_rejected" : "rate_limited";
      return "stop";
  }
}

/** Adds an error's kind to the report: a MailError kind or the error's name, nothing else. */
export function noteKind(report: MailRunReport, error: unknown): void {
  const kind =
    error instanceof MailError ? error.kind : error instanceof Error ? error.name : "error";
  if (!report.errorKinds.includes(kind)) {
    report.errorKinds.push(kind);
  }
}

export abstract class DaytimeMailRun implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger(this.constructor.name);
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private stopped = false;

  protected abstract readonly label: string;
  protected abstract readonly lockKey: number;

  protected constructor(private readonly connections: LockConnections) {}

  protected abstract available(): boolean;
  protected abstract run(now: Date): Promise<MailRunReport>;

  onApplicationBootstrap(): void {
    this.schedule(FIRST_CHECK_DELAY_MS + randomInt(FIRST_CHECK_JITTER_MS));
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
    if (this.stopped || !this.available() || !inSendingWindow(now)) {
      return;
    }
    const runner = this.connections.createQueryRunner();
    let locked = false;
    try {
      await runner.connect();
      const [row] = parseRows(
        "daytimeMailRun.lock",
        LockRow,
        await runner.query("SELECT pg_try_advisory_lock($1) AS locked", [this.lockKey]),
      );
      locked = row?.locked === true;
      if (!locked) {
        // Another instance is running: the normal case, not logged.
        return;
      }
      this.log(await this.run(now));
    } catch (error) {
      // The error name only: a database error can quote values from the statement.
      const name = error instanceof Error ? error.name : "error";
      this.logger.error(`${this.label} run failed (${name}); retrying at the next check`);
    } finally {
      if (locked) {
        await runner.query("SELECT pg_advisory_unlock($1)", [this.lockKey]).catch(() => undefined);
      }
      await runner.release().catch(() => undefined);
    }
  }

  private log(report: MailRunReport): void {
    const total = report.sent + report.noAddress + report.addressRejected + report.failed;
    if (total === 0 && report.errorKinds.length === 0) {
      return;
    }
    const kinds = report.errorKinds.length > 0 ? ` errors=${report.errorKinds.join(",")}` : "";
    const stopped = report.stopped ? ` stopped=${report.stopped}` : "";
    const line = `${this.label}: sent=${report.sent} no_address=${report.noAddress} address_rejected=${report.addressRejected} failed=${report.failed}${kinds}${stopped}`;
    if (report.stopped === "mail_rejected") {
      this.logger.error(line);
    } else {
      this.logger.log(line);
    }
  }
}
