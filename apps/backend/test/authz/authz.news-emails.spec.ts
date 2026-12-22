import "reflect-metadata";
import { createHmac, randomBytes } from "node:crypto";
import { NEWS_EMAIL_CONSENT, NewsEmailsResponse } from "@flump/api-contract";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { FeatureStatesService } from "../../src/features/feature-states.service";
import {
  InMemoryIdentityAdapter,
  USER_IDENTITY_ADAPTER,
} from "../../src/identity/identity.adapter";
import { InMemoryMailer, MailError, MAILER } from "../../src/mail/mailer";
import { sealConfirmLink } from "../../src/modules/news-emails/confirm-link";
import { SITE_REQUEST_LIMITS } from "../../src/modules/news-emails/news-emails.service";
import { NewsEmailsSync } from "../../src/modules/news-emails/news-emails.sync";
import { RESEND_CONTACTS } from "../../src/modules/news-emails/resend-contacts";
import { AccountDeletionService } from "../../src/modules/privacy/account-deletion.service";
import type { SharedRateLimitStore } from "../../src/security/rate-limit.store";
import { SHARED_RATE_LIMIT_STORE } from "../../src/security/shared-rate-limit";
import { resolveDbTestMode } from "../../src/testing/dbTestMode";
import { FakeResendContacts } from "../../src/testing/fakeResendContacts";
import { must } from "../../src/testing/must";
import { parseBody } from "../support/parse-body";
import { ROUTE_MATRIX } from "./matrix";
import { bootAuthzHarness, truncateAll, USER_A, USER_B } from "./support";
import type { AuthzHarness } from "./support";

// Migrations run on boot; see support.ts.
vi.mock("../../src/config/typeorm.options", async (importOriginal) =>
  (await import("./support.js")).withMigrations(await importOriginal()),
);

const dbMode = resolveDbTestMode(process.env);
const signingKey = randomBytes(24);
const EMAIL_A = "alex@example.invalid";
const EMAIL_B = "bo@example.invalid";
const VISITOR = "visitor@example.invalid";
const version = NEWS_EMAIL_CONSENT.version;

interface NewsRow {
  user_id: string | null;
  contact_id: string | null;
  address_code: string | null;
  subscribed: boolean;
  source: string;
  unsubscribe_source: string | null;
  sync_due: boolean;
}

const tokenFrom = (text: string) =>
  must(/https:\/\/app\.example\.invalid\/email\/confirm\?token=([\w-]+)/.exec(text)?.[1]);

const unsubscribeEvent = (id: string, at = new Date()) => ({
  type: "contact.updated",
  created_at: at.toISOString(),
  data: { id, unsubscribed: true },
});

/**
 * News and offers by email, real AppModule on real Postgres with Resend's list, WorkOS and the
 * mailer in memory: sign-in on the switch's routes, one person's choice theirs alone, the website's
 * form and confirm link, Resend's webhook, and Flump's record and Resend's list staying the same
 * through outages, address changes and account deletion.
 */
describe.skipIf(dbMode === "skip")("authz: news emails (real Postgres)", () => {
  let h: AuthzHarness;
  let sync: NewsEmailsSync;
  const contacts = new FakeResendContacts();
  const identity = new InMemoryIdentityAdapter();
  const mailer = new InMemoryMailer();
  const exercised = new Set<string>();
  const ran = (key: string, kind: "authn" | "idor" | "public" = "idor") =>
    exercised.add(`${key}:${kind}`);

  beforeAll(async () => {
    h = await bootAuthzHarness({
      env: {
        WEB_ORIGIN: "https://app.example.invalid",
        RESEND_WEBHOOK_SECRET: `whsec_${signingKey.toString("base64")}`,
        DELETION_TOMBSTONE_KEY: randomBytes(32).toString("hex"),
      },
      overrides: (b) =>
        b
          .overrideProvider(MAILER)
          .useValue(mailer)
          .overrideProvider(RESEND_CONTACTS)
          .useValue(contacts)
          .overrideProvider(USER_IDENTITY_ADAPTER)
          .useValue(identity),
    });
    sync = h.app.get(NewsEmailsSync);
  }, 60_000);

  afterAll(async () => {
    const expected = Object.entries(ROUTE_MATRIX)
      .filter(([, row]) => row.spec === "news-emails")
      .flatMap(([key, row]) =>
        row.status === "covered" ? [`${key}:authn`, `${key}:idor`] : [`${key}:public`],
      )
      .sort();
    expect([...exercised].sort()).toEqual(expected);
    await h?.close();
  });

  beforeEach(async () => {
    await sync.run();
    await truncateAll(h.dataSource);
    await h.resetRateLimits();
    h.app.get(AccountDeletionService).clearErasedCache();
    contacts.held.clear();
    contacts.down = false;
    contacts.loseNextAnswer = false;
    contacts.duringNextJoin = undefined;
    mailer.sent.length = 0;
    mailer.failWith = null;
    identity.emails = new Map([
      [USER_A, EMAIL_A],
      [USER_B, EMAIL_B],
    ]);
    identity.unverified.clear();
    await h.dataSource.query(
      `INSERT INTO "user_profiles" ("user_id") VALUES ($1), ($2) ON CONFLICT DO NOTHING`,
      [USER_A, USER_B],
    );
    await setArea("on");
  });

  async function setArea(state: "off" | "testers" | "on") {
    await h.dataSource.query(
      `INSERT INTO "feature_states" ("key", "state") VALUES ('mailingList', $1)
       ON CONFLICT ("key") DO UPDATE SET "state" = EXCLUDED."state"`,
      [state],
    );
    h.app.get(FeatureStatesService).forget();
  }

  const rows = async (): Promise<Array<NewsRow>> =>
    h.dataSource.query(
      `SELECT "user_id", "contact_id", "address_code", "subscribed", "source",
         "unsubscribe_source", "sync_due_at" IS NOT NULL AS "sync_due"
       FROM "news_subscriptions" ORDER BY "user_id" NULLS LAST, "consented_at"`,
    );
  const age = (days: number) =>
    h.dataSource.query(
      `UPDATE "news_subscriptions" SET "consented_at" = "consented_at" - $1 * interval '1 day',
         "unsubscribed_at" = "unsubscribed_at" - $1 * interval '1 day'`,
      [days],
    );
  /** Makes rows and deletions that wait out a failed try due now. */
  const retryNow = async () => {
    await h.dataSource.query(
      `UPDATE "news_subscriptions" SET "sync_due_at" = now() WHERE "sync_due_at" IS NOT NULL`,
    );
    await h.dataSource.query(`UPDATE "resend_contact_deletions" SET "due_at" = now()`);
    await sync.run();
  };

  const join = { subscribed: true, consentVersion: version, source: "settings" };
  const leave = { subscribed: false, source: "settings" };
  const put = async (token: string, body: object) => {
    const res = await h.call("put", "/news-emails", token, body);
    await sync.run();
    return res;
  };
  const read = async (token: string) =>
    parseBody(NewsEmailsResponse, (await h.call("get", "/news-emails", token)).body);

  const request = (email = VISITOR, consentVersion: string = version) =>
    h.call("post", "/news-emails/site-requests", undefined, { email, consentVersion });
  const confirm = (token: string) => h.call("post", "/news-emails/confirm", undefined, { token });
  const joinOnSite = async (email = VISITOR) => {
    const issuedAt = new Date();
    const token = sealConfirmLink({ email, consentVersion: version, issuedAt });
    expect((await confirm(token)).status).toBe(204);
    return token;
  };

  const webhook = (payload: unknown, headers: Record<string, string> = {}) => {
    const body = JSON.stringify(payload);
    const id = "msg_1";
    const timestamp = String(Math.floor(Date.now() / 1000));
    const signature = `v1,${createHmac("sha256", signingKey)
      .update(`${id}.${timestamp}.${body}`)
      .digest("base64")}`;
    const sent = {
      "Content-Type": "application/json",
      "svix-id": id,
      "svix-timestamp": timestamp,
      "svix-signature": signature,
      ...headers,
    };
    return h.call("post", "/webhooks/resend").set(sent).send(body);
  };
  const erase = () => h.app.get(AccountDeletionService).deleteAccount(USER_A);

  describe("the switch", () => {
    it.each([
      ["GET /news-emails", "get", undefined],
      ["PUT /news-emails", "put", join],
    ] as const)(
      "%s: no, expired and dev-bypass tokens get 401, nothing written",
      async (key, method, body) => {
        for (const token of [undefined, h.tokens.expired, h.tokens.dev]) {
          expect((await h.call(method, "/news-emails", token, body)).status).toBe(401);
        }
        expect(await rows()).toEqual([]);
        ran(key, "authn");
      },
    );

    it("one person's choice is theirs alone, and reaches Resend's list", async () => {
      const on = await put(h.tokens.a, join);
      expect(on.status).toBe(200);
      expect(on.body).toEqual({ available: true, subscribed: true });
      expect(contacts.reachable()).toEqual([EMAIL_A]);

      const probe = await put(h.tokens.b, { ...leave, userId: USER_A });
      expect(probe.status).toBe(400);
      expect((await put(h.tokens.b, leave)).body).toEqual({ available: true, subscribed: false });
      ran("PUT /news-emails");
      expect((await read(h.tokens.b)).subscribed).toBe(false);
      expect((await read(h.tokens.a)).subscribed).toBe(true);
      ran("GET /news-emails");
      expect(await rows()).toHaveLength(1);

      expect((await put(h.tokens.a, leave)).body).toEqual({ available: true, subscribed: false });
      expect(contacts.reachable()).toEqual([]);
      expect((await rows())[0]).toMatchObject({ unsubscribe_source: "settings", sync_due: false });
    });

    it("refuses to join on old wording or while the area is off, and always lets a person leave", async () => {
      const stale = await put(h.tokens.a, { ...join, consentVersion: "news-emails-0" });
      expect([stale.status, stale.body]).toMatchObject([409, { code: "consent_outdated" }]);
      await put(h.tokens.a, join);
      await setArea("off");
      const closed = await put(h.tokens.b, join);
      expect([closed.status, closed.body]).toMatchObject([409, { code: "news_unavailable" }]);
      expect(await read(h.tokens.a)).toEqual({ available: false, subscribed: true });
      expect((await put(h.tokens.a, leave)).body).toEqual({ available: false, subscribed: false });
      expect(contacts.reachable()).toEqual([]);
    });

    it("joins nobody while Resend's unsubscribes could not reach Flump", async () => {
      vi.stubEnv("RESEND_WEBHOOK_SECRET", "");
      try {
        expect((await put(h.tokens.a, join)).status).toBe(409);
      } finally {
        vi.unstubAllEnvs();
      }
    });

    it("keeps the choice through a Resend outage and tells Resend afterwards", async () => {
      contacts.down = true;
      expect((await put(h.tokens.a, join)).status).toBe(200);
      expect((await rows())[0]).toMatchObject({ subscribed: true, sync_due: true });
      contacts.down = false;
      await retryNow();
      expect(contacts.reachable()).toEqual([EMAIL_A]);

      contacts.down = true;
      await put(h.tokens.a, leave);
      contacts.down = false;
      await retryNow();
      expect(contacts.reachable()).toEqual([]);
      expect((await rows())[0]).toMatchObject({ sync_due: false });
    });
  });

  describe("whose address it is", () => {
    it("an account joins only with a verified address, and never touches the real owner's place", async () => {
      await joinOnSite(EMAIL_B);
      await contacts.unsubscribe(must((await rows())[0]?.contact_id));
      identity.emails.set(USER_A, EMAIL_B);
      identity.unverified.add(USER_A);
      const refused = await h.call("put", "/news-emails", h.tokens.a, join);
      expect([refused.status, refused.body.code]).toEqual([409, "email_unverified"]);
      expect(contacts.reachable()).toEqual([]);
      expect(await rows()).toMatchObject([{ user_id: null, contact_id: expect.any(String) }]);

      // Nor does an account already on the list follow a change to an unverified address.
      await put(h.tokens.b, join);
      const before = contacts.reachable();
      identity.emails.set(USER_B, VISITOR);
      identity.unverified.add(USER_B);
      await sync.check();
      expect(contacts.reachable()).toEqual(before);
    });

    it.each(["an email's link, still at Resend", "a contact Resend has since lost"])(
      "moving to an address whose emails were stopped does not start them again (%s)",
      async (left) => {
        await put(h.tokens.a, join);
        await age(1);
        await joinOnSite(EMAIL_B);
        const id = must(contacts.byEmail(EMAIL_B)).id;
        await contacts.unsubscribe(id);
        const later = new Date(Date.now() + 1000);
        await webhook(unsubscribeEvent(id, later));
        if (left.startsWith("a contact")) {
          contacts.held.delete(id);
          const gone = { type: "contact.deleted", created_at: later.toISOString(), data: { id } };
          await webhook(gone);
        }
        identity.emails.set(USER_A, EMAIL_B);
        await sync.check();
        await retryNow();
        expect(contacts.reachable()).toEqual([]);
        expect(await rows()).toMatchObject([
          { user_id: USER_A, subscribed: false, unsubscribe_source: "resend" },
        ]);
      },
    );

    it("nor does taking over the address of another account that stopped them", async () => {
      await put(h.tokens.b, join);
      await put(h.tokens.a, join);
      await age(1);
      await put(h.tokens.b, leave);
      identity.emails.delete(USER_B);
      identity.emails.set(USER_A, EMAIL_B);
      await sync.check();
      await retryNow();
      expect(contacts.reachable()).toEqual([]);
      expect(await read(h.tokens.a)).toMatchObject({ subscribed: false });
    });

    it("a website sign-up never joins the account that used the address before", async () => {
      await put(h.tokens.a, join);
      await put(h.tokens.a, leave);
      identity.emails.set(USER_A, "moved@example.invalid");
      await age(1);
      await joinOnSite(EMAIL_A);
      await sync.check();
      expect(await rows()).toMatchObject([
        { user_id: USER_A, subscribed: false },
        { user_id: null, subscribed: true, source: "site" },
      ]);
      expect(contacts.reachable()).toEqual([EMAIL_A]);
      expect(await read(h.tokens.a)).toMatchObject({ subscribed: false });
    });
  });

  describe("the website's form", () => {
    it("sends one email with a link, stores no address, and joins only once confirmed", async () => {
      expect((await request()).status).toBe(204);
      ran("POST /news-emails/site-requests", "public");
      expect(mailer.sent).toHaveLength(1);
      const [mail] = mailer.sent;
      expect(must(mail).to).toBe(VISITOR);
      expect(contacts.held.size).toBe(0);
      expect(await rows()).toEqual([]);
      const buckets = await h.dataSource.query(`SELECT * FROM "rate_limit_buckets"`);
      expect(JSON.stringify(buckets)).not.toContain("visitor");

      const token = tokenFrom(must(mail).text);
      expect((await confirm(token)).status).toBe(204);
      ran("POST /news-emails/confirm", "public");
      expect(contacts.reachable()).toEqual([VISITOR]);
      const [row] = await rows();
      expect(row).toMatchObject({ user_id: null, source: "site", subscribed: true });
      expect(row?.address_code).toMatch(/^[0-9a-f]{64}$/);
      expect(JSON.stringify(await rows())).not.toContain("visitor");
    });

    it("answers the same for an address that had its email today, and sends no second one", async () => {
      expect((await request()).status).toBe(204);
      const again = await request(VISITOR.toUpperCase());
      expect([again.status, again.text]).toEqual([204, ""]);
      expect((await request("visitor+tag@example.invalid")).status).toBe(204);
      expect(mailer.sent).toHaveLength(1);
    });

    it("counts every spelling of one Gmail mailbox as one address", async () => {
      for (const same of ["a.b+x@gmail.com", "ab@gmail.com", "A.B@googlemail.com"]) {
        expect((await request(same)).status).toBe(204);
      }
      expect(mailer.sent).toHaveLength(1);
    });

    it("limits each caller, and all requests in a day", async () => {
      for (let i = 0; i < SITE_REQUEST_LIMITS.perClient.limit; i += 1) {
        expect((await request(`p${i}@example.invalid`)).status).toBe(204);
      }
      const refused = await request("one-more@example.invalid");
      expect(refused.status).toBe(429);
      expect(refused.headers["retry-after"]).toBeDefined();

      await h.resetRateLimits();
      mailer.sent.length = 0;
      const { total } = SITE_REQUEST_LIMITS;
      const limits = h.app.get<SharedRateLimitStore>(SHARED_RATE_LIMIT_STORE);
      for (let i = 1; i < total.limit; i += 1) {
        await limits.hit("news-confirm:total", [total]);
      }
      expect((await request("last@example.invalid")).status).toBe(204);
      expect((await request("too-many@example.invalid")).status).toBe(503);
      expect(mailer.sent).toHaveLength(1);
    });

    it("says to try later when email is down, and nothing when the address is refused", async () => {
      mailer.failWith = new MailError("recipient_rejected");
      expect((await request()).status).toBe(204);
      mailer.failWith = new MailError("unavailable");
      expect((await request("other@example.invalid")).status).toBe(503);
    });

    it("is closed unless the area is on for everyone", async () => {
      const token = sealConfirmLink({
        email: VISITOR,
        consentVersion: version,
        issuedAt: new Date(),
      });
      for (const state of ["off", "testers"] as const) {
        await setArea(state);
        expect((await request()).status, state).toBe(409);
        expect((await confirm(token)).status, state).toBe(503);
      }
      expect(mailer.sent).toHaveLength(0);
      expect(contacts.held.size).toBe(0);
    });

    it("refuses a made-up link, old wording and an address that is not one", async () => {
      expect((await confirm(randomBytes(80).toString("base64url"))).body).toMatchObject({
        code: "link_invalid",
      });
      const old = sealConfirmLink({
        email: VISITOR,
        consentVersion: "news-emails-0",
        issuedAt: new Date(),
      });
      expect((await confirm(old)).status).toBe(400);
      expect((await request(VISITOR, "news-emails-0")).status).toBe(409);
      expect((await request("not an address")).status).toBe(400);
      expect(contacts.held.size).toBe(0);
    });

    it("a link works once: it never adds back someone who has left since", async () => {
      const token = await joinOnSite();
      expect((await confirm(token)).status).toBe(204);
      const id = must((await rows())[0]?.contact_id);
      await contacts.unsubscribe(id);
      expect((await webhook(unsubscribeEvent(id, new Date(Date.now() + 1000)))).status).toBe(200);
      expect((await confirm(token)).body).toMatchObject({ code: "link_invalid" });
      expect(contacts.reachable()).toEqual([]);

      // Nor once the contact has gone from Resend.
      contacts.held.delete(id);
      const created_at = new Date(Date.now() + 1000).toISOString();
      await webhook({ type: "contact.deleted", created_at, data: { id } });
      expect(await rows()).toMatchObject([{ contact_id: null }]);
      expect((await confirm(token)).body).toMatchObject({ code: "link_invalid" });
      expect(contacts.reachable()).toEqual([]);
    });

    it("confirming again renews the one-way code, so that the account still finds it", async () => {
      await joinOnSite();
      const code = (await rows())[0]?.address_code;
      await h.dataSource.query(`UPDATE "news_subscriptions" SET "address_code" = 'old-key'`);
      await joinOnSite();
      expect(await rows()).toMatchObject([{ address_code: code, subscribed: true }]);
    });

    it("keeps nothing when Resend is down, and the link still works afterwards", async () => {
      contacts.down = true;
      const token = sealConfirmLink({
        email: VISITOR,
        consentVersion: version,
        issuedAt: new Date(),
      });
      expect((await confirm(token)).status).toBe(503);
      expect(await rows()).toEqual([]);
      contacts.down = false;
      expect((await confirm(token)).status).toBe(204);
    });
  });

  describe("a website sign-up by someone with an account", () => {
    it("shows in Settings, and leaving there stops the emails", async () => {
      await joinOnSite(EMAIL_A.toUpperCase());
      expect(await read(h.tokens.b)).toMatchObject({ subscribed: false });
      expect(await read(h.tokens.a)).toMatchObject({ subscribed: true });
      expect(await rows()).toMatchObject([{ user_id: USER_A, address_code: null, source: "site" }]);
      await put(h.tokens.a, leave);
      expect(contacts.reachable()).toEqual([]);
    });

    it("leaving without opening Settings first stops them too", async () => {
      await joinOnSite(EMAIL_A);
      expect((await put(h.tokens.a, leave)).body).toMatchObject({ subscribed: false });
      expect(contacts.reachable()).toEqual([]);
    });

    it("never matches an address the account has not verified", async () => {
      await joinOnSite(EMAIL_A);
      identity.unverified.add(USER_A);
      expect(await read(h.tokens.a)).toMatchObject({ subscribed: false });
      await put(h.tokens.a, leave);
      expect(contacts.reachable()).toEqual([EMAIL_A]);
      expect(await rows()).toMatchObject([{ user_id: null, subscribed: true }]);
    });

    it("the later of two choices stands, in one row", async () => {
      await put(h.tokens.a, join);
      await put(h.tokens.a, leave);
      await age(1);
      contacts.held.clear();
      await joinOnSite(EMAIL_A);
      expect(await read(h.tokens.a)).toMatchObject({ subscribed: true });
      await retryNow();
      expect(await rows()).toMatchObject([{ user_id: USER_A, subscribed: true, source: "site" }]);
      expect(contacts.reachable()).toEqual([EMAIL_A]);
    });

    it("says it could not, rather than that they have left, when WorkOS cannot answer", async () => {
      await joinOnSite(EMAIL_A);
      const down = vi
        .spyOn(identity, "getVerifiedEmail")
        .mockRejectedValue(new Error("WorkOS is down"));
      try {
        expect((await put(h.tokens.a, leave)).status).toBe(503);
        expect((await h.call("get", "/news-emails", h.tokens.a)).status).toBe(200);
      } finally {
        down.mockRestore();
      }
    });
  });

  describe("a lost answer from Resend", () => {
    it("leaving still stops a contact Flump never heard back about", async () => {
      contacts.loseNextAnswer = true;
      await put(h.tokens.a, join);
      expect(contacts.reachable()).toEqual([EMAIL_A]);
      expect((await rows())[0]).toMatchObject({ contact_id: null });
      await put(h.tokens.a, leave);
      expect(contacts.reachable()).toEqual([]);
      expect((await rows())[0]).toMatchObject({
        contact_id: [...contacts.held.keys()][0],
        sync_due: false,
      });
    });

    it("opening Settings does not undo an unsubscribe Flump has not heard of", async () => {
      await put(h.tokens.a, join);
      await put(h.tokens.a, leave);
      await age(1);
      await joinOnSite(EMAIL_A);
      const id = must([...contacts.held.keys()][0]);
      await contacts.unsubscribe(id);
      await read(h.tokens.a);
      await sync.run();
      expect(contacts.reachable()).toEqual([]);
      await age(1);
      await sync.check();
      expect(await read(h.tokens.a)).toMatchObject({ subscribed: false });
    });

    it("nor does a join still on its way, once a website sign-up has put the address there", async () => {
      contacts.down = true;
      await put(h.tokens.a, join);
      contacts.down = false;
      await joinOnSite(EMAIL_A);
      await contacts.unsubscribe(must(contacts.byEmail(EMAIL_A)).id);
      await retryNow();
      expect(contacts.reachable()).toEqual([]);
    });

    it("a late unsubscribe is told to Resend again, in case a join overtook it", async () => {
      await put(h.tokens.a, join);
      const id = must((await rows())[0]?.contact_id);
      await webhook(unsubscribeEvent(id, new Date(Date.now() + 1000)));
      await sync.run();
      expect(contacts.reachable()).toEqual([]);
    });

    it("the comparison leaves a choice Resend has not been told of yet", async () => {
      await put(h.tokens.a, join);
      await put(h.tokens.a, leave);
      contacts.down = true;
      await put(h.tokens.a, join);
      contacts.down = false;
      await sync.check();
      expect((await rows())[0]).toMatchObject({ subscribed: true });
      await retryNow();
      expect(contacts.reachable()).toEqual([EMAIL_A]);
    });
  });

  describe("deleting an account", () => {
    it("removes the record and the address at Resend, trying again after an outage", async () => {
      await put(h.tokens.a, join);
      await put(h.tokens.b, join);
      contacts.down = true;
      expect(await erase()).toEqual({ status: "deleted" });
      await sync.run();
      expect(await rows()).toMatchObject([{ user_id: USER_B }]);
      contacts.down = false;
      await retryNow();
      expect([...contacts.held.values()].map((c) => c.email)).toEqual([EMAIL_B]);
      expect(await h.dataSource.query(`SELECT * FROM "resend_contact_deletions"`)).toEqual([]);
    });

    it("while Resend is being told of a join, still removes the address", async () => {
      let erased: Promise<unknown> | undefined;
      contacts.duringNextJoin = async () => {
        erased = erase();
        await erased;
      };
      expect((await put(h.tokens.a, join)).status).toBeLessThan(500);
      await erased;
      await retryNow();
      expect(contacts.held.size).toBe(0);
      expect(await rows()).toEqual([]);
    });

    it("removes a website sign-up that never met the account", async () => {
      await joinOnSite(EMAIL_A);
      await joinOnSite(VISITOR);
      await erase();
      await sync.run();
      expect(await rows()).toHaveLength(1);
      expect([...contacts.held.values()].map((c) => c.email)).toEqual([VISITOR]);
    });

    it("keeps the login until that sign-up is gone, so a retry can finish", async () => {
      await joinOnSite(EMAIL_A);
      const before = identity.deletedUsers.length;
      const down = vi
        .spyOn(identity, "getVerifiedEmail")
        .mockRejectedValue(new Error("WorkOS is down"));
      expect(await erase()).toEqual({ status: "identity_pending" });
      down.mockRestore();
      expect(identity.deletedUsers).toHaveLength(before);
      expect(await erase()).toEqual({ status: "deleted" });
      expect(await rows()).toEqual([]);
    });
  });

  describe("Resend's webhook", () => {
    it("takes the person off the list, and only on Resend's signature", async () => {
      await put(h.tokens.a, join);
      const id = must((await rows())[0]?.contact_id);
      const event = unsubscribeEvent(id, new Date(Date.now() + 1000));
      const forged = await webhook(event, {
        "svix-signature": `v1,${randomBytes(32).toString("base64")}`,
      });
      expect(forged.status).toBe(401);
      expect((await rows())[0]?.subscribed).toBe(true);

      const real = await webhook(event);
      expect([real.status, real.body]).toEqual([200, { received: true }]);
      ran("POST /webhooks/resend", "public");
      expect((await rows())[0]).toMatchObject({ subscribed: false, unsubscribe_source: "resend" });
      expect(await read(h.tokens.a)).toMatchObject({ subscribed: false });
    });

    it("a late delivery does not undo a newer choice to join", async () => {
      await put(h.tokens.a, join);
      const id = must((await rows())[0]?.contact_id);
      await webhook(unsubscribeEvent(id, new Date(Date.now() - 60_000)));
      expect((await rows())[0]?.subscribed).toBe(true);
    });

    it("counts a contact deleted at Resend as left", async () => {
      await put(h.tokens.a, join);
      const id = must((await rows())[0]?.contact_id);
      const at = new Date(Date.now() + 1000).toISOString();
      await webhook({ type: "contact.deleted", created_at: at, data: { id } });
      expect((await rows())[0]).toMatchObject({ subscribed: false, contact_id: null });
    });

    it("ignores other events, refuses a body it cannot read, and answers 503 with no secret", async () => {
      expect((await webhook({ type: "email.sent", created_at: new Date(), data: {} })).status).toBe(
        200,
      );
      expect((await webhook({ type: "contact.updated" })).status).toBe(400);
      vi.stubEnv("RESEND_WEBHOOK_SECRET", "");
      try {
        expect((await webhook(unsubscribeEvent("contact-1"))).status).toBe(503);
      } finally {
        vi.unstubAllEnvs();
      }
    });
  });

  describe("the regular comparison with Resend's list", () => {
    it("records an unsubscribe whose webhook was lost, and never undoes one", async () => {
      await put(h.tokens.a, join);
      await age(1);
      await contacts.unsubscribe(must((await rows())[0]?.contact_id));
      await sync.check();
      expect((await rows())[0]).toMatchObject({ subscribed: false, unsubscribe_source: "resend" });
      expect(contacts.reachable()).toEqual([]);
    });

    it("tells Resend again about someone who has left but is still on its list", async () => {
      await put(h.tokens.a, join);
      await put(h.tokens.a, leave);
      const [contact] = contacts.held.values();
      contacts.held.set(must(contact).id, { ...must(contact), unsubscribed: false });
      await sync.check();
      expect(contacts.reachable()).toEqual([]);
    });

    it("follows a changed sign-in address and removes the old one", async () => {
      await put(h.tokens.a, join);
      identity.emails.set(USER_A, "new@example.invalid");
      await sync.check();
      expect([...contacts.held.values()].map((c) => c.email)).toEqual(["new@example.invalid"]);
    });

    it("never asks WorkOS about someone without an account", async () => {
      await joinOnSite();
      const asked = [vi.spyOn(identity, "getUserEmail"), vi.spyOn(identity, "getVerifiedEmail")];
      await sync.check();
      for (const spy of asked) {
        expect(spy).not.toHaveBeenCalled();
        spy.mockRestore();
      }
    });

    it("12 months after leaving, Resend forgets the address; only an account keeps its record", async () => {
      await put(h.tokens.a, join);
      await put(h.tokens.a, leave);
      await joinOnSite();
      const siteContact = must((await rows())[1]?.contact_id);
      await contacts.unsubscribe(siteContact);
      await webhook(unsubscribeEvent(siteContact, new Date(Date.now() + 1000)));
      await age(360);
      await sync.check();
      expect(contacts.held.size).toBe(2);
      await age(10);
      await sync.check();
      expect(contacts.held.size).toBe(0);
      expect(await rows()).toMatchObject([{ user_id: USER_A, contact_id: null }]);
    });

    it("leaves a contact Flump has no record of for the owner to look at", async () => {
      await contacts.subscribe("unknown@example.invalid");
      await sync.check();
      expect(contacts.held.size).toBe(1);
    });
  });
});
