import { randomUUID } from "node:crypto";
import type { ConfirmEmailChangeResponse, StartEmailChangeResponse } from "@flump/api-contract";
import {
  ConflictException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
  UnprocessableEntityException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { recordAuditEvent } from "../../audit/audit-events";
import type { AuditEventManager } from "../../audit/audit-events";
import type { AuthGate } from "../../auth/auth-gate";
import { AUTH_GATE } from "../../auth/auth-gate";
import { isBetaUserIdAllowedByEnv } from "../../auth/beta-access";
import { safeErrorSummary } from "../../common/log-safe";
import { EmailChangeRefusedError, USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { MAILER, MailError } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { emailChangedEmail } from "./email-changed-email";

/** How long the sign-in provider may take over one step. */
const PROVIDER_TIMEOUT_MS = 10_000;
/** Waits before the second and third try at the notice. */
const NOTICE_RETRY_DELAYS_MS = [2000, 15_000];
/** Waits before each look at whether a change with a lost answer was made. */
const RECHECK_DELAYS_MS = [5000, 30_000, 120_000];

const unavailable = () =>
  new ServiceUnavailableException("Your email cannot be changed right now. Please try again.");

const sameAddress = (a: string, b: string): boolean =>
  a.trim().toLowerCase() === b.trim().toLowerCase();

const wait = (ms: number) =>
  new Promise<void>((resolve) => {
    setTimeout(resolve, ms).unref();
  });

/** `work`, or a `TimeoutError` once the provider has taken too long. */
async function inTime<T>(work: Promise<T>): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<never>((_, reject) => {
    timer = setTimeout(() => {
      const error = new Error("Sign-in provider timed out");
      error.name = "TimeoutError";
      reject(error);
    }, PROVIDER_TIMEOUT_MS);
  });
  try {
    return await Promise.race([work, late]);
  } finally {
    clearTimeout(timer);
  }
}

/** What the service uses of the database: a transaction for the audit row. */
export interface EmailChangeDb {
  transaction<R>(work: (manager: AuditEventManager) => Promise<R>): Promise<R>;
}

/**
 * Changing the email a person signs in with. The sign-in provider holds the address, emails the
 * code and makes the change; Flump stores and logs neither address. Once it is made, the old
 * address is told, so a person whose account was taken over finds out. That notice is Flump's own
 * mail, so without a mailer no change is offered.
 */
@Injectable()
export class EmailChangeService {
  private readonly logger = new Logger(EmailChangeService.name);
  /** The lost answer being followed up for each person, newest only. */
  private readonly watched = new Map<string, Promise<string>>();

  constructor(
    @Inject(USER_IDENTITY_ADAPTER) private readonly identity: UserIdentityAdapter,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(AUTH_GATE) private readonly gate: AuthGate,
    @Inject(DataSource) private readonly dataSource: EmailChangeDb,
  ) {}

  async start(userId: string, newEmail: string): Promise<StartEmailChangeResponse> {
    const current = await this.currentEmail(userId);
    if (sameAddress(current, newEmail)) {
      throw new ConflictException({
        code: "email_unchanged",
        message: "You already sign in with that email address.",
      });
    }
    if (await this.invitedByAddress(userId)) {
      throw new ConflictException({
        code: "email_change_needs_support",
        message: "Your invitation is tied to your email address. Ask us to change it.",
      });
    }
    try {
      return await inTime(this.identity.startEmailChange(userId, newEmail));
    } catch (error) {
      if (error instanceof EmailChangeRefusedError) {
        // Never says why. "Taken" and "not an address" read the same, and the rate limit keeps this
        // from being a way to find out who has an account.
        throw new UnprocessableEntityException({
          code: "email_change_refused",
          message: "That email address cannot be used. Check it, or try another.",
        });
      }
      this.logger.warn(`Email change not started: ${safeErrorSummary(error)}`);
      throw unavailable();
    }
  }

  async confirm(userId: string, code: string): Promise<ConfirmEmailChangeResponse> {
    const old = await this.currentEmail(userId);
    let email: string;
    const attempt = this.identity.confirmEmailChange(userId, code);
    try {
      email = await inTime(attempt);
    } catch (error) {
      if (error instanceof EmailChangeRefusedError) {
        throw new UnprocessableEntityException({
          code: "email_change_code_refused",
          message: "That code did not work. Check it, or ask for a new one.",
        });
      }
      this.logger.warn(`Email change answer lost: ${safeErrorSummary(error)}`);
      // The change may have been made all the same, and then the old address must still be told.
      const now = await this.readAgain(userId);
      if (!now || sameAddress(now, old)) {
        void this.watchLateChange(userId, old, attempt);
        throw unavailable();
      }
      email = now;
    }
    await this.changed(userId, old);
    return { email };
  }

  /** The address now held, or null when it cannot be read. */
  private async readAgain(userId: string): Promise<string | null> {
    try {
      return await this.currentEmail(userId);
    } catch {
      return null;
    }
  }

  /**
   * After a lost answer, finds out whether the change was made, so the old address is told however
   * the provider failed: a late answer says so itself, and after a late failure the address is read
   * again for a while. Never throws. It stops once the person's change is told some other way, so
   * nobody is told twice. A restart in that time loses the notice, since keeping it would mean storing
   * the address (docs/audit/plans/decisions/2026-12-23-change-sign-in-email.md).
   */
  private async watchLateChange(
    userId: string,
    old: string,
    attempt: Promise<string>,
  ): Promise<void> {
    this.watched.set(userId, attempt);
    const over = () => this.watched.get(userId) !== attempt;
    try {
      await attempt;
      if (!over()) {
        await this.changed(userId, old);
      }
      return;
    } catch (error) {
      if (error instanceof EmailChangeRefusedError) {
        this.stopWatching(userId, attempt);
        return;
      }
    }
    let now: string | null = null;
    for (const delay of RECHECK_DELAYS_MS) {
      await wait(delay);
      now = await this.readAgain(userId);
      if (over()) {
        return;
      }
      if (now && !sameAddress(now, old)) {
        await this.changed(userId, old);
        return;
      }
    }
    this.stopWatching(userId, attempt);
    if (now) {
      this.logger.warn("Email change with a lost answer: the address has not changed");
    } else {
      this.logger.error("Email change with a lost answer: the address could not be checked");
    }
  }

  private stopWatching(userId: string, attempt: Promise<string>): void {
    if (this.watched.get(userId) === attempt) {
      this.watched.delete(userId);
    }
  }

  /** The change is made: records it, and tells the old address. Never throws. */
  private async changed(userId: string, old: string): Promise<void> {
    this.watched.delete(userId);
    try {
      // In a transaction of its own, so a signed-in request's insert takes the write fence.
      await this.dataSource.transaction((manager) =>
        recordAuditEvent(manager, { userId, action: "user.email_changed" }),
      );
    } catch (error) {
      this.logger.error(`Email change not recorded: ${safeErrorSummary(error)}`);
    }
    // Not awaited: the change is made, and a slow mail provider must not make it look failed.
    void this.tellOldAddress(old, new Date());
  }

  /** The address the person signs in with now. 503 when it, or the notice to it, is out of reach. */
  private async currentEmail(userId: string): Promise<string> {
    if (!this.mailer.configured) {
      this.logger.warn("Email change refused: Flump's own mail is not set up");
      throw unavailable();
    }
    let email: string | null = null;
    try {
      email = await inTime(this.identity.getUserEmail(userId));
    } catch (error) {
      this.logger.warn(`Email change lookup failed: ${safeErrorSummary(error)}`);
    }
    if (!email) {
      throw unavailable();
    }
    return email;
  }

  /** Only `BETA_ALLOWED_EMAILS` lets them in, so a new address would shut them out. */
  private async invitedByAddress(userId: string): Promise<boolean> {
    if (isBetaUserIdAllowedByEnv(process.env, userId)) {
      return false;
    }
    try {
      const { member } = await this.gate.answer(userId, {
        erased: false,
        member: true,
        terms: false,
      });
      return !member;
    } catch (error) {
      this.logger.warn(`Email change membership check failed: ${safeErrorSummary(error)}`);
      throw unavailable();
    }
  }

  /** Never throws. The same key on every try, so a retry after a lost answer sends no second email. */
  private async tellOldAddress(to: string, changedAt: Date): Promise<void> {
    const message = {
      to,
      ...emailChangedEmail(changedAt),
      idempotencyKey: `email-changed:${randomUUID()}`,
    };
    for (const delay of [...NOTICE_RETRY_DELAYS_MS, null]) {
      try {
        await this.mailer.send(message);
        return;
      } catch (error) {
        const final =
          delay === null ||
          (error instanceof MailError &&
            (error.kind === "recipient_rejected" || error.kind === "rejected"));
        if (final) {
          this.logger.error(`Email change notice not sent: ${safeErrorSummary(error)}`);
          return;
        }
        await wait(delay);
      }
    }
  }
}
