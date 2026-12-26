import { createHash } from "node:crypto";
import { getUkCalendarDate } from "@flump/format";
import { Inject, Injectable, Optional } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { plusProduct, subscriptionProduct } from "../../billing/plus-products";
import { nextRenewal, REMINDER_DAYS, renewalNeedsReminder } from "../../billing/renewal-reminders";
import { BILLING_STRIPE_CLIENT, subscriptionPeriodEnd } from "../../billing/stripe.client";
import type { BillingStripeClient } from "../../billing/stripe.client";
import { parseRows } from "../../common/parse-rows";
import type { PlusEmailKind, PlusEmailOutcome } from "../../entities/plus-email.entity";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { emptyMailRunReport, noteKind, tally } from "../../mail/daytime-mail-run";
import type { MailOutcome, MailRunReport } from "../../mail/daytime-mail-run";
import { MAILER, MailError } from "../../mail/mailer";
import type { Mailer, MailMessage } from "../../mail/mailer";
import { readWebOrigin } from "../imports/review-url";
import { isErasedIn } from "../privacy/erased-in";
import { tryLockUserDataShared } from "../privacy/user-data-lock";
import { cancelledEmail, reminderEmail, renewedEmail } from "./plus-email-words";

const PLUS_EMAIL_LIMITS = { sendsPerRun: 200, sendIntervalMs: 600 } as const;

export const PLUS_EMAIL_CLOCK = "PLUS_EMAIL_CLOCK";

export interface PlusEmailClock {
  sleep(ms: number): Promise<void>;
}

export const systemPlusEmailClock: PlusEmailClock = {
  sleep: (ms) =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    }),
};

const QUEUED = `
  SELECT "provider_ref", "kind", "about_at", "user_id" FROM "plus_emails"
  WHERE "outcome" IS NULL AND "kind" IN ('renewed', 'cancelled')
    AND "created_at" > $1::timestamptz - interval '14 days'
  ORDER BY "created_at", "provider_ref"`;

const QueuedRow = z.object({
  provider_ref: z.string(),
  kind: z.enum(["renewed", "cancelled"]),
  about_at: z.date(),
  user_id: z.string(),
});

const RENEWING_SOON = `
  SELECT g."provider_ref", g."user_id", g."current_period_end",
    ARRAY(SELECT e."kind"::text FROM "plus_emails" e
      WHERE e."provider_ref" = g."provider_ref" AND e."about_at" = g."current_period_end"
        AND e."outcome" IS NOT NULL) AS "done",
    (SELECT max(e."about_at") FROM "plus_emails" e
      WHERE e."provider_ref" = g."provider_ref" AND e."kind" = 'reminder'
        AND e."outcome" = 'sent') AS "last_reminded"
  FROM "entitlement_grants" g
  WHERE g."source" = 'stripe' AND g."status" = 'active'
    AND g."current_period_end" > $1::timestamptz
    AND g."current_period_end" <=
      $1::timestamptz + make_interval(days => CASE WHEN g."plan" = 'annual' THEN $2::int ELSE $3::int END)
  ORDER BY g."current_period_end", g."provider_ref"`;

const RenewingRow = z.object({
  provider_ref: z.string(),
  user_id: z.string(),
  current_period_end: z.date(),
  done: z.array(z.string()),
  last_reminded: z.date().nullable(),
});
type Renewing = z.infer<typeof RenewingRow>;

interface PlusEmailKey {
  providerRef: string;
  kind: PlusEmailKind;
  aboutAt: Date;
  userId: string;
}

function plusEmailIdempotencyKey({ providerRef, kind, aboutAt }: PlusEmailKey): string {
  const subject = createHash("sha256").update(providerRef).digest("hex").slice(0, 32);
  return `plus-email:${kind}:${subject}:${aboutAt.getTime()}`;
}

export function reminderKindDue(
  daysAway: number,
  isAnnual: boolean,
): "reminder" | "early_reminder" | null {
  const { reminder, early_reminder: early } = REMINDER_DAYS;
  if (daysAway <= reminder.earliest && daysAway >= reminder.latest) {
    return "reminder";
  }
  return isAnnual && daysAway <= early.earliest && daysAway >= early.latest
    ? "early_reminder"
    : null;
}

const daysBetween = (from: string, to: string) => (Date.parse(to) - Date.parse(from)) / 86_400_000;

@Injectable()
export class PlusEmailSender {
  private notDue: { day: string; refs: Set<string> } = { day: "", refs: new Set() };

  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identity: Pick<UserIdentityAdapter, "getUserContact">,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(PLUS_EMAIL_CLOCK) private readonly clock: PlusEmailClock,
    @Optional()
    @Inject(BILLING_STRIPE_CLIENT)
    private readonly stripe: Pick<
      BillingStripeClient,
      "findRenewal" | "retrieveSubscription"
    > | null = null,
  ) {}

  async run(
    now: Date,
    sendsPerRun: number = PLUS_EMAIL_LIMITS.sendsPerRun,
  ): Promise<MailRunReport> {
    const report = emptyMailRunReport();
    const webOrigin = readWebOrigin(process.env);
    const stripe = this.stripe;
    if (webOrigin === null || !stripe) {
      return report;
    }
    const today = getUkCalendarDate(now);
    if (this.notDue.day !== today) {
      this.notDue = { day: today, refs: new Set() };
    }
    const queued = parseRows(
      "plusEmails.queued",
      QueuedRow,
      await this.dataSource.query(QUEUED, [now]),
    );
    const renewing = parseRows(
      "plusEmails.renewing",
      RenewingRow,
      await this.dataSource.query(RENEWING_SOON, [
        now,
        REMINDER_DAYS.early_reminder.earliest + 1,
        REMINDER_DAYS.reminder.earliest + 1,
      ]),
    );
    const jobs = [
      ...queued.map((row) => () => this.sendQueued(stripe, row, { today, webOrigin }, report)),
      ...renewing.map((row) => () => this.remind(stripe, row, { today, webOrigin }, report)),
    ];
    for (const job of jobs) {
      if (report.sent >= sendsPerRun) {
        return report;
      }
      let outcome: MailOutcome;
      try {
        outcome = await job();
      } catch (error) {
        noteKind(report, error);
        outcome = "failed";
      }
      if (tally(report, outcome) === "stop") {
        return report;
      }
      if (outcome === "sent") {
        await this.clock.sleep(PLUS_EMAIL_LIMITS.sendIntervalMs);
      }
    }
    return report;
  }

  private async sendQueued(
    stripe: Pick<BillingStripeClient, "retrieveSubscription">,
    row: z.infer<typeof QueuedRow>,
    context: { today: string; webOrigin: string },
    report: MailRunReport,
  ): Promise<MailOutcome> {
    const key: PlusEmailKey = {
      providerRef: row.provider_ref,
      kind: row.kind,
      aboutAt: row.about_at,
      userId: row.user_id,
    };
    const sub = await stripe.retrieveSubscription(row.provider_ref);
    const product = subscriptionProduct(sub);
    const cancelledAt = sub.canceled_at ? sub.canceled_at * 1000 : null;
    const stillTrue =
      row.kind === "cancelled" ? cancelledAt === row.about_at.getTime() : !sub.ended_at;
    const endsAt =
      sub.ended_at || sub.cancel_at
        ? new Date((sub.ended_at || sub.cancel_at || 0) * 1000)
        : subscriptionPeriodEnd(sub);
    if (!product || !endsAt || !stillTrue) {
      await this.close(key, "not_needed");
      return "skipped";
    }
    const email =
      row.kind === "cancelled"
        ? cancelledEmail({ ...product, ...context, endsOn: getUkCalendarDate(endsAt) })
        : renewedEmail({ ...product, ...context, renewedOn: getUkCalendarDate(row.about_at) });
    return this.deliver(key, email, report);
  }

  private async remind(
    stripe: Pick<BillingStripeClient, "findRenewal">,
    row: Renewing,
    { today, webOrigin }: { today: string; webOrigin: string },
    report: MailRunReport,
  ): Promise<MailOutcome> {
    const expected = reminderKindDue(
      daysBetween(today, getUkCalendarDate(row.current_period_end)),
      true,
    );
    if (
      expected === null ||
      row.done.includes(expected) ||
      this.notDue.refs.has(row.provider_ref)
    ) {
      return "skipped";
    }
    const renewal = await stripe.findRenewal(row.provider_ref);
    const product = plusProduct(renewal?.lookupKey);
    if (!renewal || !product) {
      this.notDue.refs.add(row.provider_ref);
      return "skipped";
    }
    const renewsOn = getUkCalendarDate(renewal.renewsAt);
    const kind = reminderKindDue(daysBetween(today, renewsOn), product.plan === "annual");
    const thenOn = getUkCalendarDate(
      nextRenewal(renewal.renewsAt, product.plan, renewal.billingAnchor),
    );
    const lastRemindedOrStarted = getUkCalendarDate(row.last_reminded ?? renewal.startedAt);
    if (
      kind === null ||
      !renewalNeedsReminder({ plan: product.plan, paymentAfter: thenOn, lastRemindedOrStarted })
    ) {
      this.notDue.refs.add(row.provider_ref);
      return "skipped";
    }
    const { amountDue, laterPrice, previous } = renewal;
    return this.deliver(
      {
        providerRef: row.provider_ref,
        kind,
        aboutAt: renewal.renewsAt,
        userId: row.user_id,
      },
      reminderEmail({
        ...product,
        webOrigin,
        today,
        renewsOn,
        amountDue,
        laterPrice,
        thenOn,
        previous: previous && {
          amount: previous.amount,
          paidOn: getUkCalendarDate(previous.paidAt),
        },
      }),
      report,
    );
  }

  private async deliver(
    key: PlusEmailKey,
    email: Pick<MailMessage, "subject" | "text" | "html">,
    report: MailRunReport,
  ): Promise<MailOutcome> {
    const contact = await this.identity.getUserContact(key.userId);
    if (!(await this.claim(key))) {
      return "skipped";
    }
    if (!contact?.email) {
      await this.close(key, "no_address");
      return "no_address";
    }
    try {
      await this.mailer.send({
        to: contact.email,
        ...email,
        idempotencyKey: plusEmailIdempotencyKey(key),
      });
    } catch (error) {
      noteKind(report, error);
      if (!(error instanceof MailError)) {
        return "failed";
      }
      switch (error.kind) {
        case "rate_limited":
          return "rate_limited";
        case "rejected":
          return "refused";
        case "recipient_rejected":
          await this.close(key, "address_rejected");
          return "address_rejected";
        default:
          return "failed";
      }
    }
    await this.close(key, "sent").catch((error: unknown) => {
      noteKind(report, error);
    });
    return "sent";
  }

  private async claim({ providerRef, kind, aboutAt, userId }: PlusEmailKey): Promise<boolean> {
    return this.dataSource.transaction(async (em) => {
      if (!(await tryLockUserDataShared(em, userId)) || (await isErasedIn(em, userId))) {
        return false;
      }
      await em.query(
        `INSERT INTO "plus_emails" ("provider_ref", "kind", "about_at", "user_id")
         VALUES ($1, $2, $3, $4) ON CONFLICT DO NOTHING`,
        [providerRef, kind, aboutAt, userId],
      );
      const open: unknown = await em.query(
        `SELECT 1 FROM "plus_emails"
         WHERE "provider_ref" = $1 AND "kind" = $2 AND "about_at" = $3 AND "outcome" IS NULL`,
        [providerRef, kind, aboutAt],
      );
      return Array.isArray(open) && open.length === 1;
    });
  }

  private async close(
    { providerRef, kind, aboutAt }: PlusEmailKey,
    outcome: PlusEmailOutcome,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE "plus_emails"
       SET "outcome" = $4, "sent_at" = CASE WHEN $4 = 'sent' THEN now() END
       WHERE "provider_ref" = $1 AND "kind" = $2 AND "about_at" = $3 AND "outcome" IS NULL`,
      [providerRef, kind, aboutAt, outcome],
    );
  }
}
