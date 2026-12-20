import { createHash } from "node:crypto";
import { checkInDateForMonth } from "@flump/finance-engine";
import { Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { parseRows } from "../../common/parse-rows";
import type { CheckInReminderOutcome } from "../../entities/check-in-reminder-send.entity";
import { FeatureStatesService } from "../../features/feature-states.service";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { MAILER, MailError } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { readWebOrigin } from "../imports/review-url";
import { isErasedIn } from "../privacy/erased-in";
import { tryLockUserDataShared } from "../privacy/user-data-lock";
import { londonDate } from "../snapshots/london-date";
import { checkInReminderEmail } from "./check-in-reminder-email";

/**
 * One run's limits. Resend allows 2 requests a second by default, so sends are at least 600 ms
 * apart; a run makes at most 200 attempts (about two minutes), failed ones included, and the next
 * run, 15 minutes later, carries on after the last person tried. People are read 100 at a time while looking for the next one due.
 */
export const CHECK_IN_REMINDER_LIMITS = {
  sendsPerRun: 200,
  sendIntervalMs: 600,
  pageSize: 100,
} as const;

export const CHECK_IN_REMINDER_CLOCK = "CHECK_IN_REMINDER_CLOCK";

/** A wait, injectable so tests do not wait. */
export interface CheckInReminderClock {
  sleep(ms: number): Promise<void>;
}

export const systemCheckInReminderClock: CheckInReminderClock = {
  sleep: (ms) =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    }),
};

/** What one run did, in counts and error kinds only: never an address, an id or a token. */
export interface CheckInReminderRunReport {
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

/** The retry key for one person's reminder for one month. The user id is hashed, not sent. */
export function checkInReminderIdempotencyKey(userId: string, month: string): string {
  const subject = createHash("sha256").update(userId).digest("hex").slice(0, 32);
  return `check-in-reminder:${subject}:${month}`;
}

/**
 * Everyone who may be due this month (`$1` month "YYYY-MM", `$2` today in London): opted in with a
 * token, did not opt in today (turning reminders on never fires an instant email), has not finished
 * this month's check-in, and has no closed reminder row for the month (an open claim stays listed,
 * to be retried). The check-in day itself is checked afterwards with the engine's rule.
 */
const CANDIDATES = `
  SELECT c."user_id", c."unsubscribe_token", p."check_in_day"
  FROM "check_in_reminder_consents" c
  LEFT JOIN "user_profiles" p ON p."user_id" = c."user_id"
  WHERE c."opted_in" = true AND c."unsubscribe_token" IS NOT NULL
    AND (c."consented_at" IS NULL
      OR (c."consented_at" AT TIME ZONE 'Europe/London')::date <> $2::date)
    AND NOT EXISTS (
      SELECT 1 FROM "snapshot_checkins" s
      WHERE s."user_id" = c."user_id" AND s."month" = $1 AND s."completed_at" IS NOT NULL
    )
    AND NOT EXISTS (
      SELECT 1 FROM "check_in_reminder_sends" r
      WHERE r."user_id" = c."user_id" AND r."month" = $1 AND r."outcome" IS NOT NULL
    )
    AND c."user_id" > $3
  ORDER BY c."user_id"
  LIMIT $4`;

const CandidateRow = z.object({
  user_id: z.string(),
  unsubscribe_token: z.string(),
  check_in_day: z.number().int().nullable(),
});
type Candidate = z.infer<typeof CandidateRow>;

const ClaimRow = z.object({ token: z.string().nullable() });

type Outcome =
  | "sent"
  | "skipped"
  | "no_address"
  | "address_rejected"
  | "failed"
  | "rate_limited"
  | "refused";

/**
 * Sends the monthly check-in reminders due now (E30 PR3). Run by CheckInReminderScheduler under its
 * advisory lock, so one run at a time across instances. For each person due: read the address from
 * WorkOS, claim the month's row in a short transaction under the shared user-data lock (an account
 * being erased or reset is skipped; an erased one has a tombstone), send with no lock or
 * transaction held, then close the row. The provider's Idempotency-Key covers a crash between the
 * send and the close. Addresses are never logged or stored.
 */
@Injectable()
export class CheckInReminderSender {
  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identity: Pick<UserIdentityAdapter, "getUserContact">,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(FeatureStatesService) private readonly features: Pick<
      FeatureStatesService,
      "isEnabled"
    >,
    @Inject(CHECK_IN_REMINDER_CLOCK) private readonly clock: CheckInReminderClock,
  ) {}

  /**
   * Where the last run stopped, for the month it ran in: the last person it finished with. The
   * next run starts after them and comes round to the start, so people whose attempts keep failing
   * (a failed lookup or claim) use up one run's cap at most once a lap and never hold back those
   * after them. Kept in memory on this instance: a restart, or a run on another instance, starts
   * from the first person again, which is safe (a closed row is never tried again).
   */
  private resume: { month: string; after: string } | null = null;

  async run(
    now: Date,
    limits: { sendsPerRun: number; pageSize: number } = CHECK_IN_REMINDER_LIMITS,
  ): Promise<CheckInReminderRunReport> {
    const report: CheckInReminderRunReport = {
      sent: 0,
      noAddress: 0,
      addressRejected: 0,
      failed: 0,
      errorKinds: [],
      stopped: null,
    };
    const webOrigin = readWebOrigin(process.env);
    if (webOrigin === null) {
      return report;
    }
    const today = londonDate(now);
    const month = today.slice(0, 7);
    const start = this.resume?.month === month ? this.resume.after : "";
    // From after where the last run stopped to the end, then from the first person up to there.
    const laps: Array<{ from: string; upTo: string | null }> =
      start === ""
        ? [{ from: "", upTo: null }]
        : [
            { from: start, upTo: null },
            { from: "", upTo: start },
          ];
    let attempts = 0;
    for (const { from, upTo } of laps) {
      let after = from;
      for (;;) {
        const page = parseRows(
          "checkInReminders.candidates",
          CandidateRow,
          await this.dataSource.query(CANDIDATES, [month, today, after, limits.pageSize]),
        );
        for (const person of page) {
          // The second lap ends with the person the last run stopped after, so everyone is seen once.
          if (upTo !== null && person.user_id > upTo) {
            return report;
          }
          after = person.user_id;
          // The engine's rule: the chosen day (null is the 1st), or the month's last day if shorter.
          if (today >= checkInDateForMonth(month, person.check_in_day)) {
            // Every attempt counts, a failed one too, so a run's work stays bounded; the resume
            // point moves past it, so the next run goes on to the people after it.
            if (attempts >= limits.sendsPerRun) {
              return report;
            }
            if (await this.checkInOpen(person.user_id, report)) {
              if (attempts > 0) {
                await this.clock.sleep(CHECK_IN_REMINDER_LIMITS.sendIntervalMs);
              }
              const outcome = await this.sendOne(person, month, webOrigin, report);
              if (outcome !== "skipped") {
                attempts += 1;
              }
              if (tally(report, outcome) === "stop") {
                // This person is tried first next time.
                return report;
              }
            }
          }
          this.resume = { month, after: person.user_id };
        }
        if (page.length < limits.pageSize) {
          break;
        }
      }
    }
    return report;
  }

  /** The check-in area is open to the person: no email about a check-in they cannot open. */
  private async checkInOpen(userId: string, report: CheckInReminderRunReport): Promise<boolean> {
    try {
      return await this.features.isEnabled("checkIn", userId);
    } catch (error) {
      noteKind(report, error);
      return false;
    }
  }

  private async sendOne(
    person: Candidate,
    month: string,
    webOrigin: string,
    report: CheckInReminderRunReport,
  ): Promise<Outcome> {
    const userId = person.user_id;
    let to: string | null;
    try {
      const contact = await this.identity.getUserContact(userId);
      to = contact?.email ? contact.email : null;
    } catch (error) {
      noteKind(report, error);
      return "failed";
    }
    // The claim answers the person's unsubscribe link value, or null when another run holds the
    // month or the consent ended under the lock. Named `claimed`, not a secret compared by value.
    let claimed: string | null;
    try {
      claimed = await this.claim(userId, month, to === null ? "no_address" : null);
    } catch (error) {
      noteKind(report, error);
      return "failed";
    }
    if (to === null) {
      return claimed === null ? "skipped" : "no_address";
    }
    if (claimed === null) {
      return "skipped";
    }
    try {
      await this.mailer.send({
        to,
        ...checkInReminderEmail({ month, webOrigin, unsubscribeToken: claimed }),
        idempotencyKey: checkInReminderIdempotencyKey(userId, month),
      });
    } catch (error) {
      noteKind(report, error);
      if (error instanceof MailError && error.kind === "rate_limited") {
        return "rate_limited";
      }
      if (error instanceof MailError && error.kind === "rejected") {
        return "refused";
      }
      if (error instanceof MailError && error.kind === "recipient_rejected") {
        // The address itself was refused: record it, as a retry would fail too.
        await this.close(userId, month, "address_rejected").catch((closeError: unknown) => {
          noteKind(report, closeError);
        });
        return "address_rejected";
      }
      return "failed";
    }
    try {
      await this.close(userId, month, "sent");
    } catch (error) {
      // The email went; the open claim is retried with the same key, which sends nothing new
      // within the provider's 24 hours.
      noteKind(report, error);
    }
    return "sent";
  }

  /**
   * In one short transaction: the shared user-data lock without waiting (none while an erasure or
   * reset of this person runs), no tombstone, still opted in, then the month's row. Every attempt
   * passes here, a retry of an open claim too. With `skip` the row is closed with that outcome.
   * Answers the token to put in the link when this attempt may send (or, with `skip`, when the row
   * was recorded); null when the person is not to be emailed now.
   */
  private async claim(
    userId: string,
    month: string,
    skip: CheckInReminderOutcome | null,
  ): Promise<string | null> {
    return this.dataSource.transaction(async (em) => {
      if (!(await tryLockUserDataShared(em, userId))) {
        return null;
      }
      if (await isErasedIn(em, userId)) {
        return null;
      }
      // Read again inside the lock: an unsubscribe since the page was read stops the send.
      const [consent] = parseRows(
        "checkInReminders.consent",
        ClaimRow,
        await em.query(
          `SELECT "unsubscribe_token" AS "token" FROM "check_in_reminder_consents"
           WHERE "user_id" = $1 AND "opted_in" = true`,
          [userId],
        ),
      );
      if (!consent?.token) {
        return null;
      }
      if (skip !== null) {
        const recorded: unknown = await em.query(
          `INSERT INTO "check_in_reminder_sends" ("user_id", "month", "outcome") VALUES ($1, $2, $3)
           ON CONFLICT ("user_id", "month") DO UPDATE SET "outcome" = EXCLUDED."outcome"
             WHERE "check_in_reminder_sends"."outcome" IS NULL
           RETURNING 1`,
          [userId, month, skip],
        );
        return Array.isArray(recorded) && recorded.length > 0 ? consent.token : null;
      }
      await em.query(
        `INSERT INTO "check_in_reminder_sends" ("user_id", "month") VALUES ($1, $2)
         ON CONFLICT DO NOTHING`,
        [userId, month],
      );
      const open: unknown = await em.query(
        `SELECT 1 FROM "check_in_reminder_sends"
         WHERE "user_id" = $1 AND "month" = $2 AND "outcome" IS NULL`,
        [userId, month],
      );
      return Array.isArray(open) && open.length === 1 ? consent.token : null;
    });
  }

  /**
   * Closes an open claim. Only an open row changes, and an UPDATE never writes back a row an
   * erasure deleted, so no lock is needed.
   */
  private async close(
    userId: string,
    month: string,
    outcome: CheckInReminderOutcome,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE "check_in_reminder_sends"
       SET "outcome" = $3, "sent_at" = CASE WHEN $3 = 'sent' THEN now() END
       WHERE "user_id" = $1 AND "month" = $2 AND "outcome" IS NULL`,
      [userId, month, outcome],
    );
  }
}

/** Counts an outcome in the report; "stop" when the provider says to stop the run. */
function tally(report: CheckInReminderRunReport, outcome: Outcome): "next" | "stop" {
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
function noteKind(report: CheckInReminderRunReport, error: unknown): void {
  const kind =
    error instanceof MailError ? error.kind : error instanceof Error ? error.name : "error";
  if (!report.errorKinds.includes(kind)) {
    report.errorKinds.push(kind);
  }
}
