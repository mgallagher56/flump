import "reflect-metadata";
import { NEWS_EMAIL_CONSENT } from "@flump/api-contract";
import type { FeatureKey } from "@flump/api-contract";
import { Logger } from "@nestjs/common";
import { DataSource } from "typeorm";
import {
  afterAll,
  afterEach,
  beforeAll,
  beforeEach,
  describe,
  expect,
  it,
  vi,
} from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { cliDataSourceOptions } from "../../data-source.options";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { DisabledMailer, InMemoryMailer, MailError } from "../../mail/mailer";
import type { Mailer } from "../../mail/mailer";
import { newsAddressCode } from "../../security/keyed-ref";
import { MemorySharedRateLimitStore } from "../../security/rate-limit.store";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { FakeResendContacts } from "../../testing/fakeResendContacts";
import { must } from "../../testing/must";
import { openConfirmLink, sealConfirmLink } from "./confirm-link";
import { NewsEmailsService } from "./news-emails.service";
import type { ResendContacts } from "./resend-contacts";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const PERSON = ["user", "news", "rules"].join("_");
const OTHER = `${PERSON}_other`;
const ADDRESS = "person@example.invalid";
const VISITOR = "visitor@example.invalid";
const CLIENT = "203.0.113.7";
const version = NEWS_EMAIL_CONSENT.version;
const JOIN = { subscribed: true, consentVersion: version, source: "sign_up" };
const LEAVE = { subscribed: false };
const HOUR_MS = 3_600_000;
const DAY_MS = 86_400_000;

interface StoredChoice {
  user_id: string | null;
  contact_id: string | null;
  address_code: string | null;
  subscribed: boolean;
  source: string;
  consent_version: string;
  unsubscribe_source: string | null;
}

const refusal = (status: number, code: string, message: string) => ({
  status,
  response: { code, message },
});
const LINK_INVALID = refusal(400, "link_invalid", "This link no longer works.");
const TRY_LATER = refusal(
  503,
  "service_unavailable",
  "We could not do that just now. Please try again shortly.",
);
const TRY_TOMORROW = refusal(
  503,
  "service_unavailable",
  "We could not send the email. Please try again tomorrow.",
);
const UNAVAILABLE = refusal(409, "news_unavailable", "News emails are not available right now.");
const OUTDATED = refusal(409, "consent_outdated", "The wording has changed. Reload and try again.");

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "news email choices and refusals (real Postgres)",
  () => {
    let ds: DataSource;
    let contacts: FakeResendContacts;
    let identity: InMemoryIdentityAdapter;
    let mailer: InMemoryMailer;
    let limits: MemorySharedRateLimitStore;
    let onForEveryone: Array<FeatureKey>;
    let warn: ReturnType<typeof vi.fn<(message: unknown) => void>>;
    const kick = vi.fn<() => void>();

    const serviceWith = (
      parts: { contacts?: ResendContacts | null; mailer?: Mailer } = {},
    ): NewsEmailsService =>
      new NewsEmailsService(
        ds,
        {
          isEnabled: async (key, userId) => key === "mailingList" && userId === PERSON,
          onForEveryone: async () => onForEveryone,
        },
        parts.contacts === undefined ? contacts : parts.contacts,
        parts.mailer ?? mailer,
        identity,
        limits,
        { kick },
      );

    const rows = () =>
      ds.query<Array<StoredChoice>>(
        `SELECT "user_id", "contact_id", "address_code", "subscribed", "source",
           "consent_version", "unsubscribe_source"
         FROM "news_subscriptions" ORDER BY "consented_at", "user_id"`,
      );
    const addRow = (fields: {
      userId?: string;
      contactId?: string;
      address?: string;
      joined: Date;
      left?: Date;
    }) =>
      ds.query(
        `INSERT INTO "news_subscriptions" ("user_id", "contact_id", "address_code", "subscribed",
           "consented_at", "consent_version", "source", "unsubscribed_at", "unsubscribe_source")
         VALUES ($1, $2, $3, $4, $5, 'older', 'site', $6, $7)`,
        [
          fields.userId ?? null,
          fields.contactId ?? null,
          fields.address === undefined ? null : newsAddressCode(fields.address),
          fields.left === undefined,
          fields.joined,
          fields.left ?? null,
          fields.left === undefined ? null : "settings",
        ],
      );

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
      await ds.query(`INSERT INTO "user_profiles" ("user_id") VALUES ($1), ($2)`, [PERSON, OTHER]);
    });

    afterAll(async () => {
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await ds.query(`TRUNCATE "news_subscriptions", "resend_contact_deletions"`);
      contacts = new FakeResendContacts();
      identity = new InMemoryIdentityAdapter();
      identity.emails.set(PERSON, ADDRESS);
      mailer = new InMemoryMailer();
      limits = new MemorySharedRateLimitStore();
      onForEveryone = ["mailingList"];
      kick.mockClear();
      warn = vi.fn<(message: unknown) => void>();
      vi.spyOn(Logger.prototype, "warn").mockImplementation(warn);
      vi.spyOn(Logger.prototype, "error").mockImplementation(() => undefined);
      vi.stubEnv("RESEND_WEBHOOK_SECRET", "s".repeat(32));
      vi.stubEnv("WEB_ORIGIN", "https://app.example.invalid");
    });

    afterEach(() => {
      vi.unstubAllEnvs();
      vi.restoreAllMocks();
    });

    describe("reading the choice", () => {
      it("is available and off for someone who never joined, without asking WorkOS", async () => {
        const lookup = vi.spyOn(identity, "getVerifiedEmail");
        expect(await serviceWith().get(PERSON)).toEqual({ available: true, subscribed: false });
        expect(lookup).not.toHaveBeenCalled();
        expect(kick).not.toHaveBeenCalled();
      });

      it("is unavailable to someone the area is closed to", async () => {
        expect(await serviceWith().get(OTHER)).toEqual({ available: false, subscribed: false });
      });

      it("is unavailable with no list, or no way to hear of unsubscribes", async () => {
        const closed = { available: false, subscribed: false };
        expect(await serviceWith({ contacts: null }).get(PERSON)).toEqual(closed);
        vi.stubEnv("RESEND_WEBHOOK_SECRET", " ".repeat(3));
        expect(await serviceWith().get(PERSON)).toEqual(closed);
      });

      it("takes over the website sign-up of the same address and tells Resend", async () => {
        await addRow({ contactId: "c-1", address: ADDRESS, joined: new Date("2026-12-01") });
        expect(await serviceWith().get(PERSON)).toEqual({ available: true, subscribed: true });
        expect(kick).toHaveBeenCalledTimes(1);
        expect(await rows()).toEqual([
          {
            user_id: PERSON,
            contact_id: "c-1",
            address_code: null,
            subscribed: true,
            source: "site",
            consent_version: "older",
            unsubscribe_source: null,
          },
        ]);
      });

      it("leaves another address's sign-up alone", async () => {
        await addRow({ contactId: "c-1", address: VISITOR, joined: new Date("2026-12-01") });
        expect(await serviceWith().get(PERSON)).toEqual({ available: true, subscribed: false });
        expect(kick).not.toHaveBeenCalled();
      });

      it("looks no further for someone with no verified address", async () => {
        await addRow({ contactId: "c-1", address: ADDRESS, joined: new Date("2026-12-01") });
        identity.unverified.add(PERSON);
        expect(await serviceWith().get(PERSON)).toEqual({ available: true, subscribed: false });
        expect(warn).not.toHaveBeenCalled();
      });

      it("still answers, and logs no address, when WorkOS is down", async () => {
        await addRow({ contactId: "c-1", address: ADDRESS, joined: new Date("2026-12-01") });
        vi.spyOn(identity, "getVerifiedEmail").mockRejectedValue(new Error(`down: ${ADDRESS}`));
        expect(await serviceWith().get(PERSON)).toEqual({ available: true, subscribed: false });
        expect(warn.mock.calls).toEqual([["news sign-up lookup failed: Error (down)"]]);
      });
    });

    describe("joining and leaving with an account", () => {
      it("records the wording and the place, then tells Resend", async () => {
        expect(await serviceWith().update(PERSON, JOIN)).toEqual({
          available: true,
          subscribed: true,
        });
        expect(kick).toHaveBeenCalledTimes(1);
        expect(await rows()).toEqual([
          {
            user_id: PERSON,
            contact_id: null,
            address_code: null,
            subscribed: true,
            source: "sign_up",
            consent_version: version,
            unsubscribe_source: null,
          },
        ]);
      });

      it("leaves without asking WorkOS when no website sign-up waits", async () => {
        await addRow({ userId: PERSON, joined: new Date("2026-12-01") });
        const lookup = vi.spyOn(identity, "getVerifiedEmail").mockRejectedValue(new Error("down"));
        expect(await serviceWith().update(PERSON, LEAVE)).toEqual({
          available: true,
          subscribed: false,
        });
        expect(lookup).not.toHaveBeenCalled();
        expect(kick).toHaveBeenCalledTimes(1);
        expect(await rows()).toMatchObject([{ subscribed: false, unsubscribe_source: "settings" }]);
      });

      it("lets someone with no verified address leave", async () => {
        await addRow({ userId: PERSON, joined: new Date("2026-12-01") });
        await addRow({ contactId: "c-9", address: VISITOR, joined: new Date("2026-12-02") });
        identity.unverified.add(PERSON);
        expect(await serviceWith().update(PERSON, LEAVE)).toMatchObject({ subscribed: false });
      });

      it("names each bad field, under body", async () => {
        await expect(
          serviceWith().update(PERSON, { subscribed: "yes", extra: 1 }),
        ).rejects.toMatchObject({
          status: 400,
          response: {
            code: "validation_failed",
            message: "Request failed validation",
            issues: [
              { path: "body.subscribed", code: "invalid_type", message: expect.any(String) },
              { path: "body.extra", code: "unrecognized_keys", message: "Unknown field" },
            ],
          },
        });
      });

      it.each([
        ["the area is closed to them", OTHER, version, UNAVAILABLE],
        ["the wording has changed", PERSON, "news-emails-0", OUTDATED],
      ])("refuses a join when %s", async (_, userId, consentVersion, expected) => {
        await expect(
          serviceWith().update(userId, { ...JOIN, consentVersion }),
        ).rejects.toMatchObject(expected);
        expect(await rows()).toEqual([]);
        expect(kick).not.toHaveBeenCalled();
      });

      it("refuses a join with an unverified address", async () => {
        identity.unverified.add(PERSON);
        await expect(serviceWith().update(PERSON, JOIN)).rejects.toMatchObject(
          refusal(
            409,
            "email_unverified",
            "Verify the email address you sign in with first, then try again.",
          ),
        );
        expect(await rows()).toEqual([]);
        expect(kick).not.toHaveBeenCalled();
      });

      it("says to try later when WorkOS cannot answer, and saves nothing", async () => {
        vi.spyOn(identity, "getVerifiedEmail").mockRejectedValue(new Error(`down: ${ADDRESS}`));
        await expect(serviceWith().update(PERSON, JOIN)).rejects.toMatchObject(TRY_LATER);
        expect(await rows()).toEqual([]);
        expect(kick).not.toHaveBeenCalled();
        expect(warn.mock.calls).toEqual([["news sign-up lookup failed: Error (down)"]]);
      });
    });

    describe("the website's form", () => {
      const ask = (email = VISITOR, parts: Parameters<typeof serviceWith>[0] = {}) =>
        serviceWith(parts).requestFromSite({ email, consentVersion: version }, CLIENT);

      it("sends one confirm link that holds the address and the wording", async () => {
        const before = Date.now();
        expect(await ask()).toBeNull();
        expect(mailer.sent).toHaveLength(1);
        const message = must(mailer.sent[0], "message");
        expect(message.to).toBe(VISITOR);
        expect(message.subject).toBe("Confirm your email for Flump news and offers");
        const token = must(
          /https:\/\/app\.example\.invalid\/email\/confirm\?token=([\w-]+)/.exec(message.text)?.[1],
          "token",
        );
        const link = must(openConfirmLink(token, new Date()), "link");
        expect(link).toMatchObject({ email: VISITOR, consentVersion: version });
        expect(link.issuedAt.getTime()).toBeGreaterThanOrEqual(before);
        expect(token.length).toBeGreaterThan(64);
        expect(message.idempotencyKey).toBe(`news-confirm:${token.slice(0, 64)}`);
        expect(message.idempotencyKey).toHaveLength("news-confirm:".length + 64);
        expect(await rows()).toEqual([]);
      });

      it("counts the caller, then the day, then the address", async () => {
        const hit = vi.spyOn(limits, "hit");
        await ask();
        expect(hit.mock.calls).toEqual([
          [
            "news-confirm:client:203.0.113.7",
            [
              { limit: 5, windowMs: HOUR_MS },
              { limit: 10, windowMs: DAY_MS },
            ],
          ],
          ["news-confirm:total", [{ limit: 40, windowMs: DAY_MS }]],
          [`news-confirm:address:${VISITOR}`, [{ limit: 1, windowMs: DAY_MS }]],
        ]);
      });

      it.each([
        ["Some.One+tag@GMAIL.com", "someone@gmail.com"],
        ["some.one@googlemail.com", "someone@gmail.com"],
        ["An.Na+news+x@Example.invalid", "an.na@example.invalid"],
      ])("counts %s as the mailbox %s", async (typed, mailbox) => {
        const hit = vi.spyOn(limits, "hit");
        await ask(typed);
        expect(hit.mock.calls[2]?.[0]).toBe(`news-confirm:address:${mailbox}`);
        expect(mailer.sent.map((message) => message.to)).toEqual([typed]);
      });

      it("hands back the caller's own limit, and sends nothing", async () => {
        const refused = {
          allowed: false,
          retryAfterSeconds: 42,
          exceeded: { limit: 5, windowMs: HOUR_MS },
        };
        const hit = vi.spyOn(limits, "hit").mockResolvedValueOnce(refused);
        expect(await ask()).toEqual(refused);
        expect(hit).toHaveBeenCalledTimes(1);
        expect(mailer.sent).toEqual([]);
      });

      it("says to try tomorrow once the day's 40 emails are used, before the address counts", async () => {
        for (let n = 0; n < 40; n += 1) {
          await limits.hit("news-confirm:total", [{ limit: 40, windowMs: DAY_MS }]);
        }
        const hit = vi.spyOn(limits, "hit");
        await expect(ask()).rejects.toMatchObject(TRY_TOMORROW);
        expect(hit).toHaveBeenCalledTimes(2);
        expect(mailer.sent).toEqual([]);
      });

      it("answers the same for a second request, and sends no second email", async () => {
        await ask();
        expect(await ask()).toBeNull();
        expect(mailer.sent).toHaveLength(1);
      });

      it.each([
        [
          "the provider is busy",
          new MailError("rate_limited", 429),
          "MailError (Mail not sent) status=429",
        ],
        ["the send breaks", new Error(`broken: ${VISITOR}`), "Error (broken)"],
      ])("says to try tomorrow when %s", async (_, error, summary) => {
        vi.spyOn(mailer, "send").mockRejectedValue(error);
        await expect(ask()).rejects.toMatchObject(TRY_TOMORROW);
        expect(warn.mock.calls).toEqual([[`news confirm email not sent: ${summary}`]]);
      });

      it("does not say that the provider refused the address", async () => {
        mailer.failWith = new MailError("recipient_rejected", 422);
        expect(await ask()).toBeNull();
      });

      it("is closed with email off, with the area not on for everyone, or with no web address", async () => {
        const hit = vi.spyOn(limits, "hit");
        await expect(ask(VISITOR, { mailer: new DisabledMailer() })).rejects.toMatchObject(
          UNAVAILABLE,
        );
        onForEveryone = [];
        await expect(ask()).rejects.toMatchObject(UNAVAILABLE);
        onForEveryone = ["mailingList"];
        vi.stubEnv("NODE_ENV", "production");
        vi.stubEnv("WEB_ORIGIN", "");
        await expect(ask()).rejects.toMatchObject(UNAVAILABLE);
        expect(hit).not.toHaveBeenCalled();
        expect(mailer.sent).toEqual([]);
      });

      it("counts a whole IPv6 /48 as well, at ten times the limits for one caller", async () => {
        const hit = vi.spyOn(limits, "hit");
        await serviceWith().requestFromSite(
          { email: VISITOR, consentVersion: version },
          "2001:db8:1:2::1",
        );
        expect(hit.mock.calls.slice(0, 2)).toEqual([
          [
            "news-confirm:client:2001:db8:1:2::/64",
            [
              { limit: 5, windowMs: HOUR_MS },
              { limit: 10, windowMs: DAY_MS },
            ],
          ],
          [
            "news-confirm:client:2001:db8:1::/48",
            [
              { limit: 50, windowMs: HOUR_MS },
              { limit: 100, windowMs: DAY_MS },
            ],
          ],
        ]);
      });

      it("refuses old wording before it counts anything", async () => {
        const hit = vi.spyOn(limits, "hit");
        await expect(
          serviceWith().requestFromSite(
            { email: VISITOR, consentVersion: "news-emails-0" },
            CLIENT,
          ),
        ).rejects.toMatchObject(OUTDATED);
        expect(hit).not.toHaveBeenCalled();
      });
    });

    describe("the confirm link", () => {
      const issuedAt = new Date(Date.now() - HOUR_MS);
      const after = new Date(issuedAt.getTime() + 1);
      const before = new Date(issuedAt.getTime() - 1);
      const muchBefore = new Date(issuedAt.getTime() - DAY_MS);
      const confirm = (
        link: { consentVersion?: string; issuedAt?: Date } = {},
        parts: Parameters<typeof serviceWith>[0] = {},
      ) =>
        serviceWith(parts).confirm({
          token: sealConfirmLink({ email: VISITOR, consentVersion: version, issuedAt, ...link }),
        });

      it("puts the address on the list and records it by its code", async () => {
        await confirm();
        expect(contacts.reachable()).toEqual([VISITOR]);
        expect(await rows()).toEqual([
          {
            user_id: null,
            contact_id: "contact-1",
            address_code: newsAddressCode(VISITOR),
            subscribed: true,
            source: "site",
            consent_version: version,
            unsubscribe_source: null,
          },
        ]);
      });

      it("refuses a link it did not make, an old one and old wording", async () => {
        await expect(serviceWith().confirm({ token: "made-up" })).rejects.toMatchObject(
          LINK_INVALID,
        );
        await expect(
          confirm({ issuedAt: new Date(Date.now() - 8 * DAY_MS) }),
        ).rejects.toMatchObject(LINK_INVALID);
        await expect(confirm({ consentVersion: "news-emails-0" })).rejects.toMatchObject(
          LINK_INVALID,
        );
        expect(contacts.reachable()).toEqual([]);
      });

      it("says to try later with no list, or the area not on for everyone", async () => {
        await expect(confirm({}, { contacts: null })).rejects.toMatchObject(TRY_LATER);
        onForEveryone = [];
        await expect(confirm()).rejects.toMatchObject(TRY_LATER);
        expect(contacts.reachable()).toEqual([]);
      });

      it("says to try later when Resend is down, and records nothing", async () => {
        contacts.down = true;
        await expect(confirm()).rejects.toMatchObject(TRY_LATER);
        expect(await rows()).toEqual([]);
        expect(warn.mock.calls).toEqual([["news confirm failed: Error (Resend is down)"]]);
      });

      it.each([
        ["just before the link", before, 0],
        ["at the link's own time", issuedAt, 1],
        ["just after the link", after, 1],
      ])("a choice to leave made %s", async (_, left, refused) => {
        await addRow({ contactId: "c-1", address: VISITOR, joined: muchBefore, left });
        const answer = await confirm().then(
          () => null,
          (error: unknown) => error,
        );
        expect(answer).toEqual(refused === 1 ? expect.objectContaining(LINK_INVALID) : null);
        expect(contacts.reachable()).toEqual(refused === 1 ? [] : [VISITOR]);
      });

      it.each([
        ["left", after, 1],
        ["joined", undefined, 0],
      ])("finds by its contact an account that %s since", async (_, left, refused) => {
        contacts.held.set("c-7", { id: "c-7", email: VISITOR, unsubscribed: true });
        await addRow({ userId: OTHER, contactId: "c-7", joined: issuedAt, left });
        const answer = await confirm().then(
          () => null,
          (error: unknown) => error,
        );
        expect(answer).toEqual(refused === 1 ? expect.objectContaining(LINK_INVALID) : null);
        expect(contacts.reachable()).toEqual([]);
        expect(await rows()).toMatchObject([{ user_id: OTHER, contact_id: "c-7" }]);
      });

      it("goes by the newest of several choices about the address", async () => {
        contacts.held.set("c-7", { id: "c-7", email: VISITOR, unsubscribed: true });
        await addRow({ contactId: "c-8", address: VISITOR, joined: muchBefore, left: after });
        await addRow({ userId: OTHER, contactId: "c-7", joined: before });
        await expect(confirm()).rejects.toMatchObject(LINK_INVALID);
        expect(contacts.reachable()).toEqual([]);
      });
    });
  },
);
