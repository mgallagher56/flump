import { randomBytes } from "node:crypto";
import {
  CHECK_IN_REMINDER_CONSENT,
  issuesFromZodError,
  UnsubscribeCheckInRemindersRequest,
  UpdateCheckInRemindersRequest,
} from "@flump/api-contract";
import type { CheckInRemindersResponse, ValidationIssue } from "@flump/api-contract";
import { BadRequestException, ConflictException, Inject, Injectable } from "@nestjs/common";
import { DataSource } from "typeorm";
import type { z } from "zod";
import { CheckInReminderConsent } from "../../entities/check-in-reminder-consent.entity";
import { MAILER } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { checkInRemindersAvailable } from "./check-in-reminders.config";

/** A new unsubscribe link secret: 32 random bytes, base64url (43 characters). */
export function newUnsubscribeToken(): string {
  return randomBytes(32).toString("base64url");
}

/** The 400 the contract interceptor gives, also given here so it holds with enforcement off. */
function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
  if (result.success) {
    return result.data;
  }
  // Paths and codes only: the schema messages name the rule, never the value sent (a token).
  const issues: Array<ValidationIssue> = issuesFromZodError(result.error).map((issue) => ({
    ...issue,
    path: `body.${issue.path}`,
  }));
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues,
  });
}

/**
 * The person's choice about monthly check-in reminder emails (E30 PR3, D12): read it, turn it on
 * (with the consent wording's version) or off, or turn it off from the email's link. The writes of
 * a signed-in request run in a transaction, which takes the user-data write fence (shared lock and
 * tombstone check), as every other write does. Never logs a token.
 */
@Injectable()
export class CheckInRemindersService {
  constructor(
    @Inject(DataSource) private readonly dataSource: Pick<
      DataSource,
      "transaction" | "query" | "getRepository"
    >,
    @Inject(MAILER) private readonly mailer: Pick<Mailer, "configured">,
  ) {}

  available(): boolean {
    return checkInRemindersAvailable(this.mailer, process.env);
  }

  async get(userId: string): Promise<CheckInRemindersResponse> {
    const row = await this.dataSource
      .getRepository(CheckInReminderConsent)
      .findOne({ where: { userId }, select: { userId: true, optedIn: true } });
    return { available: this.available(), optedIn: row?.optedIn === true };
  }

  async update(userId: string, body: unknown): Promise<CheckInRemindersResponse> {
    const request = parseOrThrow(UpdateCheckInRemindersRequest, body);
    if (request.optedIn) {
      if (!this.available()) {
        throw new ConflictException({
          code: "reminders_unavailable",
          message: "Reminder emails are not available right now.",
        });
      }
      if (request.consentVersion !== CHECK_IN_REMINDER_CONSENT.version) {
        throw new ConflictException({
          code: "consent_outdated",
          message: "The reminder wording has changed. Reload and try again.",
        });
      }
    }
    await this.dataSource.transaction(async (em) => {
      if (request.optedIn) {
        // Only a row that is off (or new) changes, so a repeat opt-in keeps the first consent's
        // time and version. Off then on keeps the token it had (one is made only when there is
        // none), so the link in an email already sent still turns reminders off.
        await em.query(
          `INSERT INTO "check_in_reminder_consents" AS c
             ("user_id", "opted_in", "consented_at", "consent_version", "opted_out_at",
              "opt_out_source", "unsubscribe_token", "updated_at")
           VALUES ($1, true, now(), $2, NULL, NULL, $3, now())
           ON CONFLICT ("user_id") DO UPDATE SET
             "opted_in" = true, "consented_at" = now(), "consent_version" = EXCLUDED."consent_version",
             "opted_out_at" = NULL, "opt_out_source" = NULL,
             "unsubscribe_token" = COALESCE(c."unsubscribe_token", EXCLUDED."unsubscribe_token"),
             "updated_at" = now()
           WHERE c."opted_in" = false OR c."unsubscribe_token" IS NULL`,
          [userId, CHECK_IN_REMINDER_CONSENT.version, newUnsubscribeToken()],
        );
        return;
      }
      // Off: only a row that is on changes, so a repeat keeps the first opt-out's time and source.
      // No row means never on: nothing to record.
      await em.query(
        `UPDATE "check_in_reminder_consents"
         SET "opted_in" = false, "opted_out_at" = now(), "opt_out_source" = 'settings', "updated_at" = now()
         WHERE "user_id" = $1 AND "opted_in" = true`,
        [userId],
      );
    });
    return this.get(userId);
  }

  /**
   * The email link's unsubscribe: turns reminders off for the token's owner, source `email_link`.
   * Says nothing about whether the token matched (the controller always answers 204). The token
   * stays, so a second click is harmless, and turning on again keeps it, so the link in any email
   * already sent goes on working. An erasure deletes the row,
   * and an UPDATE never brings a deleted row back, so no lock is needed.
   */
  async unsubscribe(body: unknown): Promise<void> {
    const { token } = parseOrThrow(UnsubscribeCheckInRemindersRequest, body);
    await this.dataSource.query(
      `UPDATE "check_in_reminder_consents"
       SET "opted_in" = false, "opted_out_at" = now(), "opt_out_source" = 'email_link', "updated_at" = now()
       WHERE "unsubscribe_token" = $1 AND "opted_in" = true`,
      [token],
    );
  }
}
