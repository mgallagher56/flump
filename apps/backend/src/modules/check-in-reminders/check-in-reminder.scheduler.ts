import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { DaytimeMailRun } from "../../mail/daytime-mail-run";
import type { LockConnections } from "../../mail/daytime-mail-run";
import { MAILER } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { CheckInReminderSender } from "./check-in-reminder.sender";
import type { CheckInReminderRunReport } from "./check-in-reminder.sender";
import { checkInRemindersAvailable } from "./check-in-reminders.config";

/** pg advisory lock key for reminder runs ("CIR1" in ASCII), so overlapping runs skip. */
export const CHECK_IN_REMINDER_LOCK_KEY = 0x43_49_52_31;

@Injectable()
export class CheckInReminderScheduler extends DaytimeMailRun {
  protected readonly label = "check-in reminders";
  protected readonly lockKey = CHECK_IN_REMINDER_LOCK_KEY;

  constructor(
    @Inject(DataSource) dataSource: LockConnections,
    @Inject(CheckInReminderSender) private readonly sender: Pick<CheckInReminderSender, "run">,
    @Inject(MAILER) private readonly mailer: Pick<Mailer, "configured">,
  ) {
    super(dataSource);
  }

  protected available(): boolean {
    return checkInRemindersAvailable(this.mailer, process.env);
  }

  protected run(now: Date): Promise<CheckInReminderRunReport> {
    return this.sender.run(now);
  }
}
