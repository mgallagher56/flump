import { randomInt } from "node:crypto";
import { getUkClockHour } from "@flump/finance-engine";
import { Inject, Injectable, Logger } from "@nestjs/common";
import type { OnApplicationBootstrap, OnModuleDestroy } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import { MAILER } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { CheckInReminderSender } from "./check-in-reminder.sender";
import type { CheckInReminderRunReport } from "./check-in-reminder.sender";
import { checkInRemindersAvailable } from "./check-in-reminders.config";

/** The first check waits this long after boot, plus up to a minute of jitter (as retention's). */
const REMINDER_FIRST_CHECK_DELAY_MS = 4 * 60 * 1000;
const REMINDER_FIRST_CHECK_JITTER_MS = 60 * 1000;
/** Between checks. */
const REMINDER_CHECK_INTERVAL_MS = 15 * 60 * 1000;

/** pg advisory lock key for reminder runs ("CIR1" in ASCII), so overlapping runs skip. */
export const CHECK_IN_REMINDER_LOCK_KEY = 0x43_49_52_31;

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
interface LockConnections {
  createQueryRunner(): {
    connect(): Promise<void>;
    release(): Promise<void>;
    /** Rows as pg answers them; each read is parsed with `parseRows`. */
    query(sql: string, params?: Array<number>): Promise<ReadonlyArray<object>>;
  };
}

/**
 * Sends the monthly check-in reminders from inside the backend (D13 revised, following retention's
 * D5 revised: no separate cron service). Every instance checks every 15 minutes, starting a few
 * minutes after boot. A check does nothing unless reminders are available (the mailer is set up and
 * CHECK_IN_REMINDERS_ENABLED is true, read at each check) and it is 09:00 to 20:00 in London. A
 * run holds a session advisory lock on one dedicated connection, so any number of instances never
 * run at once. Failures are logged by kind only and retried at the next check; they never reach the
 * request path or stop the process. Logs carry counts and error kinds only.
 */
@Injectable()
export class CheckInReminderScheduler implements OnApplicationBootstrap, OnModuleDestroy {
  private readonly logger = new Logger("CheckInReminders");
  private timer: ReturnType<typeof setTimeout> | undefined;
  private running: Promise<void> | undefined;
  private stopped = false;

  constructor(
    @Inject(DataSource) private readonly dataSource: LockConnections,
    @Inject(CheckInReminderSender) private readonly sender: Pick<CheckInReminderSender, "run">,
    @Inject(MAILER) private readonly mailer: Pick<Mailer, "configured">,
  ) {}

  onApplicationBootstrap(): void {
    // Scheduled even while off: availability is read at each check, so turning it on needs no
    // restart wherever the platform lets a variable change without one.
    this.schedule(REMINDER_FIRST_CHECK_DELAY_MS + randomInt(REMINDER_FIRST_CHECK_JITTER_MS));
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
        this.schedule(REMINDER_CHECK_INTERVAL_MS);
      });
    }, delayMs);
    // Never keeps the process alive on its own.
    this.timer.unref?.();
  }

  /** One check. Never throws. Public for tests. */
  async check(now: Date = new Date()): Promise<void> {
    if (this.stopped || !checkInRemindersAvailable(this.mailer, process.env)) {
      return;
    }
    if (!inSendingWindow(now)) {
      return;
    }
    const runner = this.dataSource.createQueryRunner();
    let locked = false;
    try {
      await runner.connect();
      const [row] = parseRows(
        "checkInReminders.lock",
        LockRow,
        await runner.query("SELECT pg_try_advisory_lock($1) AS locked", [
          CHECK_IN_REMINDER_LOCK_KEY,
        ]),
      );
      locked = row?.locked === true;
      if (!locked) {
        // Another instance is running: the normal case, not logged.
        return;
      }
      const report = await this.sender.run(now);
      this.log(report);
    } catch (error) {
      // The error name only: a database error can quote values from the statement.
      const name = error instanceof Error ? error.name : "error";
      this.logger.error(`check-in reminder run failed (${name}); retrying at the next check`);
    } finally {
      if (locked) {
        await runner
          .query("SELECT pg_advisory_unlock($1)", [CHECK_IN_REMINDER_LOCK_KEY])
          .catch(() => undefined);
      }
      await runner.release().catch(() => undefined);
    }
  }

  private log(report: CheckInReminderRunReport): void {
    const total = report.sent + report.noAddress + report.addressRejected + report.failed;
    if (total === 0 && report.errorKinds.length === 0) {
      return;
    }
    const kinds = report.errorKinds.length > 0 ? ` errors=${report.errorKinds.join(",")}` : "";
    const stopped = report.stopped ? ` stopped=${report.stopped}` : "";
    const line = `check-in reminders: sent=${report.sent} no_address=${report.noAddress} address_rejected=${report.addressRejected} failed=${report.failed}${kinds}${stopped}`;
    if (report.stopped === "mail_rejected") {
      this.logger.error(line);
    } else {
      this.logger.log(line);
    }
  }
}
