import {
  ConfirmNewsEmailsRequest,
  issuesFromZodError,
  NEWS_EMAIL_CONSENT,
  RequestNewsEmailsRequest,
  UpdateNewsEmailsRequest,
} from "@flump/api-contract";
import type { NewsEmailsResponse } from "@flump/api-contract";
import {
  BadRequestException,
  ConflictException,
  Inject,
  Injectable,
  Logger,
  ServiceUnavailableException,
} from "@nestjs/common";
import { DataSource } from "typeorm";
import { z } from "zod";
import { safeErrorSummary } from "../../common/log-safe";
import { parseRows } from "../../common/parse-rows";
import { FeatureStatesService } from "../../features/feature-states.service";
import { USER_IDENTITY_ADAPTER } from "../../identity/identity.adapter";
import type { UserIdentityAdapter } from "../../identity/identity.adapter";
import { MAILER, MailError } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { addressLimits } from "../../security/client-key";
import { newsAddressCode } from "../../security/keyed-ref";
import type { RateLimitDecision, SharedRateLimitStore } from "../../security/rate-limit.store";
import { SHARED_RATE_LIMIT_STORE } from "../../security/shared-rate-limit";
import { readWebOrigin } from "../imports/review-url";
import { confirmNewsEmail } from "./confirm-email";
import { openConfirmLink, sealConfirmLink } from "./confirm-link";
import { resendWebhookSecret } from "./news-emails.config";
import { NewsEmailsSync } from "./news-emails.sync";
import { anySiteRows, claimSiteRow, recordJoin, recordLeave, recordSiteJoin } from "./news-store";
import { RESEND_CONTACTS } from "./resend-contacts";
import type { ResendContacts } from "./resend-contacts";

const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;

/**
 * Limits on the website's form. The daily total stays well under the 100 emails a day of Resend's
 * free plan, so the form can never use up what legal notices and reminders need. The counters keep
 * a keyed one-way code of the key, never the address, and only for the window (PgRateLimitStore).
 */
export const SITE_REQUEST_LIMITS = {
  perClient: { limit: 5, windowMs: HOUR },
  perClientDaily: { limit: 10, windowMs: DAY },
  perAddress: { limit: 1, windowMs: DAY },
  total: { limit: 40, windowMs: DAY },
} as const;

/** The web app's page for the confirm link. */
const CONFIRM_PATH = "/email/confirm";

const SubscribedRow = z.object({ subscribed: z.boolean() });
const ContactRow = z.object({ subscribed: z.boolean(), decided_at: z.date() });

/** The 400 the contract interceptor gives, also given here so it holds with enforcement off. */
function parseOrThrow<S extends z.ZodType>(schema: S, value: unknown): z.output<S> {
  const result = schema.safeParse(value);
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

const linkInvalid = () =>
  new BadRequestException({ code: "link_invalid", message: "This link no longer works." });

const tryLater = () =>
  new ServiceUnavailableException({
    code: "service_unavailable",
    message: "We could not do that just now. Please try again shortly.",
  });

const tryTomorrow = () =>
  new ServiceUnavailableException({
    code: "service_unavailable",
    message: "We could not send the email. Please try again tomorrow.",
  });

const GMAIL = new Set(["gmail.com", "googlemail.com"]);

/**
 * The mailbox a limit counts. A "+tag" reaches the same one, and so do dots and either domain at
 * Gmail, so none of them gets a limit of its own.
 */
function mailbox(email: string): string {
  const at = email.lastIndexOf("@");
  const [local = ""] = email.slice(0, at).toLowerCase().split("+");
  const domain = email.slice(at + 1).toLowerCase();
  return GMAIL.has(domain) ? `${local.replaceAll(".", "")}@gmail.com` : `${local}@${domain}`;
}

/**
 * News and offers by email: joining and leaving, for account holders (Settings and sign-up) and for
 * anyone through the website's form. Flump's record is written first and NewsEmailsSync tells
 * Resend; a website sign-up is the other way round, because its address is stored nowhere else.
 * Never logs an address or a token.
 */
@Injectable()
export class NewsEmailsService {
  private readonly logger = new Logger("NewsEmails");

  constructor(
    @Inject(DataSource) private readonly dataSource: Pick<DataSource, "transaction" | "query">,
    @Inject(FeatureStatesService)
    private readonly features: Pick<FeatureStatesService, "isEnabled" | "onForEveryone">,
    @Inject(RESEND_CONTACTS) private readonly contacts: ResendContacts | null,
    @Inject(MAILER) private readonly mailer: Mailer,
    @Inject(USER_IDENTITY_ADAPTER)
    private readonly identity: Pick<UserIdentityAdapter, "getVerifiedEmail">,
    @Inject(SHARED_RATE_LIMIT_STORE) private readonly limits: Pick<SharedRateLimitStore, "hit">,
    @Inject(NewsEmailsSync) private readonly sync: Pick<NewsEmailsSync, "kick">,
  ) {}

  async get(userId: string): Promise<NewsEmailsResponse> {
    try {
      await this.claimSiteRow(userId);
    } catch (error) {
      // The page still shows; the next read, or the person's next choice, looks again.
      this.logger.warn(`news sign-up lookup failed: ${safeErrorSummary(error)}`);
    }
    return this.read(userId);
  }

  private async read(userId: string): Promise<NewsEmailsResponse> {
    const [row] = parseRows(
      "newsEmails.get",
      SubscribedRow,
      await this.dataSource.query(
        `SELECT "subscribed" FROM "news_subscriptions" WHERE "user_id" = $1`,
        [userId],
      ),
    );
    return { available: await this.openTo(userId), subscribed: row?.subscribed === true };
  }

  async update(userId: string, body: unknown): Promise<NewsEmailsResponse> {
    const request = parseOrThrow(UpdateNewsEmailsRequest, body);
    if (request.subscribed) {
      this.assertCanJoin(await this.openTo(userId), request.consentVersion);
    }
    let email: string | null = null;
    try {
      // Leaving asks WorkOS only when there is a website sign-up to look for, so that it works
      // through an outage there.
      if (request.subscribed || (await anySiteRows(this.dataSource))) {
        email = await this.identity.getVerifiedEmail(userId);
      }
      if (email !== null) {
        // First, so that leaving also stops emails asked for on the website.
        await claimSiteRow(this.dataSource, userId, email);
      }
    } catch (error) {
      this.logger.warn(`news sign-up lookup failed: ${safeErrorSummary(error)}`);
      throw tryLater();
    }
    if (request.subscribed && email === null) {
      // It may be someone else's address, and their verifying it later must not sign them up.
      throw new ConflictException({
        code: "email_unverified",
        message: "Verify the email address you sign in with first, then try again.",
      });
    }
    await this.dataSource.transaction(async (em) => {
      if (request.subscribed) {
        await recordJoin(em, userId, NEWS_EMAIL_CONSENT.version, request.source);
      } else {
        await recordLeave(em, userId);
      }
    });
    this.sync.kick();
    return this.read(userId);
  }

  /**
   * The website's form: one email with a confirm link. Says nothing about whether the address is on
   * the list or has had its email today. Answers the limit's refusal for the caller's own internet
   * address, for the controller to turn into a 429.
   */
  async requestFromSite(body: unknown, ip: string | undefined): Promise<RateLimitDecision | null> {
    const { email, consentVersion } = parseOrThrow(RequestNewsEmailsRequest, body);
    const webOrigin = readWebOrigin(process.env);
    const open = (await this.openToEveryone()) && this.mailer.configured && webOrigin !== null;
    this.assertCanJoin(open, consentVersion);

    const { perClient, perClientDaily, perAddress, total } = SITE_REQUEST_LIMITS;
    for (const { address, windows } of addressLimits(ip, [perClient, perClientDaily])) {
      const byClient = await this.limits.hit(`news-confirm:client:${address}`, windows);
      if (!byClient.allowed) {
        return byClient;
      }
    }
    // Before the address's own limit, so that a refusal here says nothing about the address.
    if (!(await this.limits.hit("news-confirm:total", [total])).allowed) {
      this.logger.error(`news confirm emails reached the day's limit of ${total.limit}`);
      throw tryTomorrow();
    }
    const address = `news-confirm:address:${mailbox(email)}`;
    if (!(await this.limits.hit(address, [perAddress])).allowed) {
      return null;
    }

    const now = new Date();
    const token = sealConfirmLink({ email, consentVersion, issuedAt: now });
    const url = `${webOrigin}${CONFIRM_PATH}?token=${token}`;
    try {
      await this.mailer.send({
        to: email,
        ...confirmNewsEmail(url, now.getUTCFullYear()),
        idempotencyKey: `news-confirm:${token.slice(0, 64)}`,
      });
    } catch (error) {
      this.logger.warn(`news confirm email not sent: ${safeErrorSummary(error)}`);
      if (!(error instanceof MailError && error.kind === "recipient_rejected")) {
        // Tomorrow, because this address has used up its one email a day.
        throw tryTomorrow();
      }
    }
    return null;
  }

  /**
   * The confirm link's button. A link adds its address once: after the person has made any later
   * choice, joining or leaving, the same link changes nothing.
   */
  async confirm(body: unknown): Promise<void> {
    const { token } = parseOrThrow(ConfirmNewsEmailsRequest, body);
    const link = openConfirmLink(token, new Date());
    if (!link || link.consentVersion !== NEWS_EMAIL_CONSENT.version) {
      throw linkInvalid();
    }
    if (!this.contacts || !(await this.openToEveryone())) {
      throw tryLater();
    }
    try {
      const known = await this.contacts.find(link.email);
      const decided = await this.lastDecision(known?.id ?? null, newsAddressCode(link.email));
      if (decided && decided.decided_at >= link.issuedAt) {
        if (decided.subscribed) {
          return;
        }
        throw linkInvalid();
      }
      const contactId = await this.contacts.subscribe(link.email);
      await this.dataSource.transaction((em) =>
        recordSiteJoin(em, contactId, newsAddressCode(link.email), NEWS_EMAIL_CONSENT.version),
      );
    } catch (error) {
      if (error instanceof BadRequestException) {
        throw error;
      }
      this.logger.warn(`news confirm failed: ${safeErrorSummary(error)}`);
      throw tryLater();
    }
  }

  /**
   * Finds a website sign-up made with the caller's own verified address and moves it to their
   * account, so that Settings shows and stops the same emails. Looked for when the person reads or
   * changes this choice; NewsEmailsSync looks before it sends their address to Resend, and deleting
   * an account looks for itself (forgetNewsSignUp).
   */
  private async claimSiteRow(userId: string): Promise<void> {
    if (!(await anySiteRows(this.dataSource))) {
      return;
    }
    const email = await this.identity.getVerifiedEmail(userId);
    if (email === null) {
      return;
    }
    if (await claimSiteRow(this.dataSource, userId, email)) {
      this.sync.kick();
    }
  }

  /** The newest choice about an address: by its contact, or by its code once Resend has lost that. */
  private async lastDecision(
    contactId: string | null,
    addressCode: string,
  ): Promise<z.output<typeof ContactRow> | null> {
    const [row] = parseRows(
      "newsEmails.lastDecision",
      ContactRow,
      await this.dataSource.query(
        `SELECT "subscribed", GREATEST("consented_at", "unsubscribed_at") AS "decided_at"
         FROM "news_subscriptions" WHERE "contact_id" = $1 OR "address_code" = $2
         ORDER BY "decided_at" DESC LIMIT 1`,
        [contactId, addressCode],
      ),
    );
    return row ?? null;
  }

  /** The list is set up at Resend, and unsubscribes there can reach Flump. */
  private get ready(): boolean {
    return this.contacts !== null && resendWebhookSecret(process.env) !== null;
  }

  private async openTo(userId: string): Promise<boolean> {
    return this.ready && (await this.features.isEnabled("mailingList", userId));
  }

  private async openToEveryone(): Promise<boolean> {
    return this.ready && (await this.features.onForEveryone()).includes("mailingList");
  }

  private assertCanJoin(open: boolean, consentVersion: string | undefined): void {
    if (!open) {
      throw new ConflictException({
        code: "news_unavailable",
        message: "News emails are not available right now.",
      });
    }
    if (consentVersion !== NEWS_EMAIL_CONSENT.version) {
      throw new ConflictException({
        code: "consent_outdated",
        message: "The wording has changed. Reload and try again.",
      });
    }
  }
}
