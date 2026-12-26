import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { DaytimeMailRun } from "../../mail/daytime-mail-run";
import type { LockConnections, MailRunReport } from "../../mail/daytime-mail-run";
import { MAILER } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { PlusEmailSender } from "./plus-email.sender";

const PLUS_EMAIL_LOCK_KEY = 0x50_4c_45_31;

@Injectable()
export class PlusEmailScheduler extends DaytimeMailRun {
  protected readonly label = "plus emails";
  protected readonly lockKey = PLUS_EMAIL_LOCK_KEY;

  constructor(
    @Inject(DataSource) dataSource: LockConnections,
    @Inject(PlusEmailSender) private readonly sender: Pick<PlusEmailSender, "run">,
    @Inject(MAILER) private readonly mailer: Pick<Mailer, "configured">,
  ) {
    super(dataSource);
  }

  protected available(): boolean {
    return this.mailer.configured;
  }

  protected run(now: Date): Promise<MailRunReport> {
    return this.sender.run(now);
  }
}
