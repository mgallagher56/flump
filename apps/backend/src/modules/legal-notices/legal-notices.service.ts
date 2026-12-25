import { createHash } from "node:crypto";
import { issuesFromZodError, SendLegalNoticesRequest } from "@flump/api-contract";
import type { LegalNoticeDocument, SendLegalNoticesResponse } from "@flump/api-contract";
import { legalChangeSummary } from "@flump/business-details/legal-change-summaries";
import { legalPage } from "@flump/business-details/legal-pages";
import type { LegalPageVersion } from "@flump/business-details/legal-pages";
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  Optional,
  ServiceUnavailableException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { safeErrorSummary } from "../../common/log-safe";
import { parseRows } from "../../common/parse-rows";
import type { LegalNoticeSkippedReason } from "../../entities/legal-notice.entity";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { MAILER, MailError } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { isErasedIn } from "../privacy/erased-in";
import { tryLockUserDataShared } from "../privacy/user-data-lock";
import { legalNoticeEmail } from "./legal-notice-email";

/**
 * Pacing for one call. Resend allows 2 requests a second by default, so sends are at least 600 ms
 * apart. One call stops after 20 sends or 15 seconds, well inside the web app's request timeout;
 * the admin sends again for the next batch.
 */
export const LEGAL_NOTICE_LIMITS = {
  sendsPerBatch: 20,
  sendIntervalMs: 600,
  batchBudgetMs: 15_000,
  /** People read from the database at a time while looking for the next one to email. */
  pageSize: 100,
} as const;

export const LEGAL_NOTICE_CLOCK = "LEGAL_NOTICE_CLOCK";

/** The time and a wait, injectable so tests neither wait nor depend on the date. */
export interface LegalNoticeClock {
  now(): Date;
  sleep(ms: number): Promise<void>;
}

const LEGAL_CHANGE_SUMMARY = "LEGAL_CHANGE_SUMMARY";

/**
 * Looks up a version's one-line change summary. The module provides none, so the table in
 * `@flump/business-details/legal-change-summaries` is used; tests pass their own.
 */
type LegalChangeSummaryLookup = (
  document: LegalNoticeDocument,
  version: string,
) => string | undefined;

export const systemLegalNoticeClock: LegalNoticeClock = {
  now: () => new Date(),
  sleep: (ms) =>
    new Promise<void>((resolve) => {
      setTimeout(resolve, ms);
    }),
};

/**
 * Who still needs the email about one version: everyone who agreed to the terms (the people bound
 * by them; erasure deletes their agreements, so an erased account is never listed), minus those
 * already emailed or recorded as skipped for this version (an open claim stays listed, to be
 * retried), minus those who already agreed to this terms version or were
 * shown this privacy version. `$1` document, `$2` version.
 */
const PENDING_FROM = `
  FROM (SELECT DISTINCT "user_id" FROM "terms_acceptances") AS people
  WHERE NOT EXISTS (
    SELECT 1 FROM "legal_notices" n
    WHERE n."user_id" = people."user_id" AND n."document" = $1 AND n."version" = $2
      AND (n."sent_at" IS NOT NULL OR n."skipped_reason" IS NOT NULL)
  )
  AND NOT EXISTS (
    SELECT 1 FROM "terms_acceptances" t
    WHERE t."user_id" = people."user_id"
      AND (CASE WHEN $1 = 'terms' THEN t."terms_version" ELSE t."privacy_notice_version" END) = $2
  )`;

const CountRow = z.object({ n: z.number().int() });
const UserRow = z.object({ user_id: z.string() });

type Outcome = "sent" | "skipped" | "failed" | "rate_limited" | "refused";

/** The retry key for one person's email about one version. The user id is hashed, not sent. */
export function legalNoticeIdempotencyKey(
  document: LegalNoticeDocument,
  version: string,
  userId: string,
): string {
  const subject = createHash("sha256").update(userId).digest("hex").slice(0, 32);
  return `legal-notice/${document}/${version}/${subject}`;
}

/**
 * Emails the legal change notice for the newest terms or privacy version (the terms promise an
 * email about any change that is more than a wording fix). Admin only (the controller's guards).
 * Each person gets one email per version: the row in `legal_notices` is claimed before the send and
 * marked after it, no lock or transaction is held across the send, and the provider's
 * Idempotency-Key (one per person, document and version) covers a crash between the two. An
 * account being erased (the user-data lock held) or already erased (a tombstone) is skipped. When
 * the provider refuses the send itself (a bad key, a domain not verified) the batch stops with 502
 * `mail_rejected`.
 * Addresses are read from WorkOS at send time and never logged or stored.
 */
@Injectable()
export class LegalNoticesService {
  private readonly logger = new Logger(LegalNoticesService.name);
  /** One send at a time in this process; a second gets 409 rather than racing the first. */
  private running = false;

  constructor(
    @Inject(DataSource) private readonly dataSource: DataSource,
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identity: Pick<UserIdentityAdapter, "getUserContact">,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(LEGAL_NOTICE_CLOCK) private readonly clock: LegalNoticeClock,
    @Optional()
    @Inject(LEGAL_CHANGE_SUMMARY)
    private readonly summaryOf: LegalChangeSummaryLookup = legalChangeSummary,
  ) {}

  async run(body: unknown): Promise<SendLegalNoticesResponse> {
    const request = parseRequest(body);
    const version = newestVersion(request.document);
    const summary = this.changeSummary(request.document, version);
    const base = {
      document: request.document,
      version: version.version,
      effectiveFrom: version.effectiveFrom,
      summary: summary ?? null,
      mailConfigured: this.mailer.configured,
      dryRun: request.dryRun,
    };
    const pending = await this.countPending(request.document, version.version);
    if (request.dryRun) {
      return { ...base, pending, sent: 0, skipped: 0, failed: 0, remaining: pending };
    }
    if (!this.mailer.configured) {
      throw new ServiceUnavailableException({
        code: "mail_not_configured",
        message: "Email is not set up on the server.",
      });
    }
    if (summary === undefined) {
      throw new ConflictException({
        code: "notice_not_ready",
        message: "This version has no change summary to send.",
      });
    }
    if (this.running) {
      throw new ConflictException({
        code: "notice_not_ready",
        message: "A send is already running. Try again when it ends.",
      });
    }
    this.running = true;
    try {
      const { counts, refused } = await this.sendBatch(request.document, { ...version, summary });
      const remaining = await this.countPending(request.document, version.version);
      this.logger.log(
        `Legal notice ${request.document} ${version.version}: sent=${counts.sent} skipped=${counts.skipped} failed=${counts.failed} remaining=${remaining}${refused ? " stopped=mail_rejected" : ""}`,
      );
      if (refused) {
        throw new BadGatewayException({
          code: "mail_rejected",
          message: "The email service refused to send. Check the API key and the sending domain.",
        });
      }
      return { ...base, pending, ...counts, remaining };
    } finally {
      this.running = false;
    }
  }

  private async countPending(document: LegalNoticeDocument, version: string): Promise<number> {
    const [row] = parseRows(
      "legalNotices.pending",
      CountRow,
      await this.dataSource.query(`SELECT count(*)::int AS "n" ${PENDING_FROM}`, [
        document,
        version,
      ]),
    );
    return row?.n ?? 0;
  }

  private async pendingPage(
    document: LegalNoticeDocument,
    version: string,
    after: string,
  ): Promise<Array<string>> {
    return parseRows(
      "legalNotices.page",
      UserRow,
      await this.dataSource.query(
        `SELECT people."user_id" ${PENDING_FROM} AND people."user_id" > $3 ORDER BY people."user_id" LIMIT $4`,
        [document, version, after, LEGAL_NOTICE_LIMITS.pageSize],
      ),
    ).map((row) => row.user_id);
  }

  /**
   * What changes on the day the newest version applies: its own summary, after those of the earlier
   * versions that apply the same day. None of those is ever in force on its own, so its change would
   * otherwise reach nobody. Undefined when the newest version has no summary.
   */
  private changeSummary(
    document: LegalNoticeDocument,
    newest: LegalPageVersion,
  ): string | undefined {
    const own = this.summaryOf(document, newest.version);
    if (own === undefined) {
      return undefined;
    }
    // The history is newest first; the email reads oldest first.
    const summaries = [own];
    for (const entry of legalPage(document).history) {
      if (entry.version !== newest.version && entry.effectiveFrom === newest.effectiveFrom) {
        const summary = this.summaryOf(document, entry.version);
        if (summary !== undefined) {
          summaries.unshift(summary);
        }
      }
    }
    return summaries.join(" ");
  }

  private async sendBatch(
    document: LegalNoticeDocument,
    version: LegalPageVersion & { summary: string },
  ): Promise<{ counts: { sent: number; skipped: number; failed: number }; refused: boolean }> {
    const counts = { sent: 0, skipped: 0, failed: 0 };
    const done = (refused = false) => ({ counts, refused });
    const started = this.clock.now().getTime();
    const email = legalNoticeEmail(document, version, this.clock.now());
    let after = "";
    let attempts = 0;
    for (;;) {
      const page = await this.pendingPage(document, version.version, after);
      for (const userId of page) {
        after = userId;
        if (attempts >= LEGAL_NOTICE_LIMITS.sendsPerBatch) {
          return done();
        }
        if (attempts > 0) {
          await this.clock.sleep(LEGAL_NOTICE_LIMITS.sendIntervalMs);
        }
        if (this.clock.now().getTime() - started >= LEGAL_NOTICE_LIMITS.batchBudgetMs) {
          return done();
        }
        const outcome = await this.sendOne(document, version.version, userId, email);
        if (outcome !== "skipped") {
          attempts += 1;
        }
        if (outcome === "rate_limited" || outcome === "refused") {
          // Resend says slow down, or refuses every send (a bad key, a domain not verified): stop
          // this batch; the person's claim stays open for the next one.
          counts.failed += 1;
          return done(outcome === "refused");
        }
        counts[outcome] += 1;
      }
      if (page.length < LEGAL_NOTICE_LIMITS.pageSize) {
        return done();
      }
    }
  }

  /**
   * One person: read the address, claim the row (a short transaction under the user-data lock),
   * then send with no transaction or lock held, then mark the row sent. A crash or failure after
   * the claim leaves an open row that a later run retries with the same Idempotency-Key. An erasure
   * that runs during the send deletes the row, and the mark then changes nothing.
   */
  private async sendOne(
    document: LegalNoticeDocument,
    version: string,
    userId: string,
    email: ReturnType<typeof legalNoticeEmail>,
  ): Promise<Outcome> {
    let to: string | null;
    try {
      const contact = await this.identity.getUserContact(userId);
      to = contact?.email ? contact.email : null;
    } catch (error) {
      this.logger.warn(`Legal notice: address lookup failed: ${safeErrorSummary(error)}`);
      return "failed";
    }
    try {
      if (!(await this.claim(userId, document, version, to === null ? "no_address" : null))) {
        return "skipped";
      }
    } catch (error) {
      this.logger.warn(`Legal notice: claim failed: ${safeErrorSummary(error)}`);
      return "failed";
    }
    if (to === null) {
      return "skipped";
    }
    try {
      await this.mailer.send({
        to,
        ...email,
        idempotencyKey: legalNoticeIdempotencyKey(document, version, userId),
      });
    } catch (error) {
      if (error instanceof MailError && error.kind === "rate_limited") {
        return "rate_limited";
      }
      if (error instanceof MailError && error.kind === "rejected") {
        return "refused";
      }
      if (error instanceof MailError && error.kind === "recipient_rejected") {
        // The address itself was refused: record it so the run can end; a retry would fail too.
        await this.close(userId, document, version, "address_rejected").catch(
          (closeError: unknown) => {
            this.logger.warn(`Legal notice: record failed: ${safeErrorSummary(closeError)}`);
          },
        );
        return "failed";
      }
      this.logger.warn(`Legal notice: send failed: ${safeErrorSummary(error)}`);
      return "failed";
    }
    try {
      await this.close(userId, document, version, null);
    } catch (error) {
      // The email went; the open claim is retried later with the same key, which sends nothing new
      // within the provider's 24 hours.
      this.logger.warn(`Legal notice: mark sent failed: ${safeErrorSummary(error)}`);
    }
    return "sent";
  }

  /**
   * In one short transaction: the shared user-data lock without waiting (false while an erasure or
   * reset of this person runs), then no tombstone, then the row. Every attempt passes here, a retry
   * of an open claim too, so a send never goes to an erased account. With `skip` the row is
   * recorded as skipped and false is returned. Otherwise the row is claimed (or an open claim from
   * an earlier attempt is taken up) and true is returned; false when it is already sent or skipped.
   */
  private async claim(
    userId: string,
    document: LegalNoticeDocument,
    version: string,
    skip: LegalNoticeSkippedReason | null,
  ): Promise<boolean> {
    return this.dataSource.transaction(async (em) => {
      if (!(await tryLockUserDataShared(em, userId))) {
        return false;
      }
      if (await isErasedIn(em, userId)) {
        return false;
      }
      if (skip !== null) {
        await em.query(
          `INSERT INTO "legal_notices" ("user_id", "document", "version", "skipped_reason")
           VALUES ($1, $2, $3, $4)
           ON CONFLICT ("user_id", "document", "version") DO UPDATE
             SET "skipped_reason" = EXCLUDED."skipped_reason"
             WHERE "legal_notices"."sent_at" IS NULL AND "legal_notices"."skipped_reason" IS NULL`,
          [userId, document, version, skip],
        );
        return false;
      }
      await em.query(
        `INSERT INTO "legal_notices" ("user_id", "document", "version") VALUES ($1, $2, $3)
         ON CONFLICT DO NOTHING`,
        [userId, document, version],
      );
      const [row] = parseRows(
        "legalNotices.claim",
        CountRow,
        await em.query(
          `SELECT count(*)::int AS "n" FROM "legal_notices"
           WHERE "user_id" = $1 AND "document" = $2 AND "version" = $3
             AND "sent_at" IS NULL AND "skipped_reason" IS NULL`,
          [userId, document, version],
        ),
      );
      return (row?.n ?? 0) === 1;
    });
  }

  /**
   * Marks an open claim sent (`reason` null) or skipped. Only an open row changes, and an UPDATE
   * never writes back a row an erasure deleted, so no lock is needed.
   */
  private async close(
    userId: string,
    document: LegalNoticeDocument,
    version: string,
    reason: LegalNoticeSkippedReason | null,
  ): Promise<void> {
    await this.dataSource.query(
      `UPDATE "legal_notices"
       SET "sent_at" = CASE WHEN $4::varchar IS NULL THEN now() END, "skipped_reason" = $4
       WHERE "user_id" = $1 AND "document" = $2 AND "version" = $3
         AND "sent_at" IS NULL AND "skipped_reason" IS NULL`,
      [userId, document, version, reason],
    );
  }
}

function newestVersion(document: LegalNoticeDocument): LegalPageVersion {
  const [newest] = legalPage(document).history;
  if (!newest) {
    throw new Error(`Legal page ${document} has no version`);
  }
  return newest;
}

/** The 400 the contract interceptor gives, also given here so it holds with enforcement off. */
function parseRequest(body: unknown): SendLegalNoticesRequest {
  const result = SendLegalNoticesRequest.safeParse(body);
  if (result.success) {
    return result.data;
  }
  throw new BadRequestException({
    code: "validation_failed",
    message: "Request failed validation",
    issues: issuesFromZodError(result.error).map((issue) => ({
      ...issue,
      path: `body.${issue.path}`,
    })),
  });
}
