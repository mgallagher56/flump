import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { resetToMigrated } from "../../../test/support/migratedDatabase";
import { queuePlusEmail } from "../../billing/plus-email-queue";
import type { BillingRenewal, BillingSubscription } from "../../billing/stripe.client";
import { cliDataSourceOptions } from "../../data-source.options";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { InMemoryMailer, MailError } from "../../mail/mailer";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { must } from "../../testing/must";
import { tombstoneExpiry, tombstoneSubjectHash } from "../privacy/tombstone-key";
import { PlusEmailSender, reminderKindDue } from "./plus-email.sender";

const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const USER = `user_plus_email_${Date.now()}`;
const SUB = `sub_${Date.now()}`;
const at = (iso: string) => new Date(iso);
const seconds = (iso: string) => at(iso).getTime() / 1000;
const NOW = at("2028-01-05T10:00:00Z");

describe("reminderKindDue", () => {
  it.each([
    [41, true, null],
    [40, true, "early_reminder"],
    [21, true, "early_reminder"],
    [20, true, null],
    [40, false, null],
    [15, false, null],
    [14, false, "reminder"],
    [14, true, "reminder"],
    [1, false, "reminder"],
    [0, false, null],
  ])("%i days before, yearly %s: %s", (days, isAnnual, expected) => {
    expect(reminderKindDue(days, isAnnual)).toBe(expected);
  });
});

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "plus email sender (real Postgres)",
  () => {
    let ds: DataSource;
    let identity: InMemoryIdentityAdapter;
    let mailer: InMemoryMailer;
    let renewal: BillingRenewal | null;
    let subscription: BillingSubscription;
    let findRenewal: ReturnType<typeof vi.fn<(id: string) => Promise<BillingRenewal | null>>>;
    let sender: PlusEmailSender;
    const tombstoneKey = randomBytes(32).toString("hex");
    const saved = { key: process.env.DELETION_TOMBSTONE_KEY, origin: process.env.WEB_ORIGIN };

    const plan = async (
      kind: "monthly" | "annual",
      renewsAt: string,
      startedAt: string,
      endedReason: string | null = null,
    ) => {
      await ds.query(
        `INSERT INTO "entitlement_grants"
           ("user_id", "source", "plan", "provider_ref", "status", "current_period_end", "ended_reason")
         VALUES ($1, 'stripe', $2, $3, $4, $5, $6)`,
        [USER, kind, SUB, endedReason ? "ended" : "active", renewsAt, endedReason],
      );
      const pence = kind === "annual" ? 4499 : 499;
      renewal = {
        renewsAt: at(renewsAt),
        startedAt: at(startedAt),
        billingAnchor: at(startedAt),
        lookupKey: `flump_plus_${kind}`,
        amountDue: pence,
        laterPrice: pence,
        previous: null,
      };
      subscription = {
        id: SUB,
        customer: "cus_1",
        status: "active",
        items: {
          data: [
            { current_period_end: seconds(renewsAt), price: { lookup_key: `flump_plus_${kind}` } },
          ],
        },
      };
    };
    const rows = async () =>
      (
        await ds.query<Array<{ kind: string; about_at: Date; outcome: string | null }>>(
          `SELECT "kind", "about_at", "outcome" FROM "plus_emails" ORDER BY "about_at", "kind"`,
        )
      ).map((row) => [row.kind, row.about_at.toISOString().slice(0, 10), row.outcome ?? "open"]);
    const queue = async (kind: "renewed" | "cancelled", aboutAt: Date, queuedAt = NOW) => {
      await queuePlusEmail(ds.manager, SUB, kind, aboutAt);
      await ds.query(`UPDATE "plus_emails" SET "created_at" = $1 WHERE "about_at" = $2`, [
        queuedAt,
        aboutAt,
      ]);
    };
    const subjects = () => mailer.sent.map((message) => message.subject);
    const newSender = () =>
      new PlusEmailSender(
        ds,
        identity,
        mailer,
        { sleep: async () => undefined },
        { findRenewal, retrieveSubscription: async () => subscription },
      );

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      process.env.DELETION_TOMBSTONE_KEY = tombstoneKey;
      process.env.WEB_ORIGIN = "https://app.example.invalid";
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: [],
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await resetToMigrated(ds);
    });

    afterAll(async () => {
      process.env.DELETION_TOMBSTONE_KEY = saved.key;
      process.env.WEB_ORIGIN = saved.origin;
      if (ds?.isInitialized) {
        await ds.destroy();
      }
    });

    beforeEach(async () => {
      await ds.query(
        `TRUNCATE "plus_emails", "entitlement_grants", "account_deletion_tombstones" CASCADE`,
      );
      identity = new InMemoryIdentityAdapter();
      identity.emails.set(USER, "person@example.invalid");
      mailer = new InMemoryMailer();
      renewal = null;
      findRenewal = vi.fn(async () => renewal);
      sender = newSender();
    });

    it("sends a yearly plan two reminders, each once", async () => {
      await plan("annual", "2028-02-10T09:00:00Z", "2027-02-10T09:00:00Z");

      await sender.run(at("2028-01-01T10:00:00Z"));
      await sender.run(at("2028-01-02T10:00:00Z"));
      expect(await rows()).toEqual([["early_reminder", "2028-02-10", "sent"]]);

      await sender.run(at("2028-01-27T10:00:00Z"));
      await sender.run(at("2028-01-28T10:00:00Z"));
      expect(await rows()).toEqual([
        ["early_reminder", "2028-02-10", "sent"],
        ["reminder", "2028-02-10", "sent"],
      ]);
      expect(subjects()).toEqual([
        "Reminder: your Flump Plus renews on 10 February 2028",
        "Reminder: your Flump Plus renews on 10 February 2028",
      ]);
      expect(new Set(mailer.sent.map((message) => message.idempotencyKey)).size).toBe(2);
    });

    it("reminds a monthly plan in its sixth month and asks Stripe once a day otherwise", async () => {
      await plan("monthly", "2028-01-15T09:00:00Z", "2027-08-15T09:00:00Z");
      await sender.run(NOW);
      await sender.run(at("2028-01-05T10:15:00Z"));
      expect(mailer.sent).toHaveLength(0);
      expect(findRenewal).toHaveBeenCalledTimes(1);

      await ds.query(`TRUNCATE "entitlement_grants" CASCADE`);
      await plan("monthly", "2028-01-15T09:00:00Z", "2027-07-15T09:00:00Z");
      await newSender().run(NOW);
      expect(await rows()).toEqual([["reminder", "2028-01-15", "sent"]]);
    });

    it("counts a monthly plan's next six months from the renewal last reminded about", async () => {
      await plan("monthly", "2028-01-15T09:00:00Z", "2027-01-15T09:00:00Z");
      await ds.query(
        `INSERT INTO "plus_emails" ("provider_ref", "kind", "about_at", "user_id", "outcome")
         VALUES ($1, 'reminder', '2027-08-15T09:00:00Z', $2, 'sent')`,
        [SUB, USER],
      );
      await sender.run(NOW);
      expect(mailer.sent).toHaveLength(0);
    });

    it("sends no reminder for a plan that will not renew", async () => {
      await plan("monthly", "2028-01-15T09:00:00Z", "2027-07-15T09:00:00Z");
      renewal = null;
      await sender.run(NOW);
      expect(mailer.sent).toHaveLength(0);
      expect(await rows()).toEqual([]);
    });

    it("sends a cancellation notice once, and none for one the person took back", async () => {
      await plan("monthly", "2028-01-20T09:00:00Z", "2027-12-20T09:00:00Z");
      const cancelledAt = "2028-01-05T09:00:00Z";
      await queue("cancelled", at(cancelledAt));
      await queue("cancelled", at(cancelledAt));
      await queue("cancelled", at("2028-01-04T09:00:00Z"));
      subscription = {
        ...subscription,
        canceled_at: seconds(cancelledAt),
        cancel_at: seconds("2028-01-20T09:00:00Z"),
      };
      renewal = null;

      await sender.run(at("2028-01-05T10:00:00Z"));
      await sender.run(at("2028-01-05T10:15:00Z"));

      expect(subjects()).toEqual(["You have cancelled Flump Plus"]);
      expect(mailer.sent[0]?.text).toContain("It ends on 20 January 2028");
      expect(await rows()).toEqual([
        ["cancelled", "2028-01-04", "not_needed"],
        ["cancelled", "2028-01-05", "sent"],
      ]);
    });

    it("tells a person their yearly plan renewed", async () => {
      await plan("annual", "2029-01-05T09:00:00Z", "2027-01-05T09:00:00Z");
      await queue("renewed", at("2028-01-05T09:00:00Z"));
      await sender.run(at("2028-01-05T10:00:00Z"));
      expect(subjects()).toEqual([
        "Your Flump Plus has renewed: you can cancel until 19 January 2028",
      ]);
    });

    it("still tells them when they cancelled in Settings first, and not once the plan has ended", async () => {
      await plan("annual", "2029-01-05T09:00:00Z", "2027-01-05T09:00:00Z");
      await queue("renewed", at("2028-01-05T09:00:00Z"));
      subscription = {
        ...subscription,
        canceled_at: seconds("2028-01-05T09:30:00Z"),
      };
      await sender.run(NOW);
      expect(subjects()).toEqual([
        "Your Flump Plus has renewed: you can cancel until 19 January 2028",
      ]);

      await ds.query(`TRUNCATE "plus_emails"`);
      await queue("renewed", at("2028-01-05T09:00:00Z"));
      subscription = { ...subscription, ended_at: seconds("2028-01-05T09:40:00Z") };
      await newSender().run(NOW);
      expect(mailer.sent).toHaveLength(1);
      expect(await rows()).toEqual([["renewed", "2028-01-05", "not_needed"]]);
    });

    it("reminds a plan bought just after midnight in summer about the right payment", async () => {
      await plan("monthly", "2027-11-30T23:30:00Z", "2027-05-31T23:30:00Z");
      await sender.run(at("2027-11-20T10:00:00Z"));
      expect(mailer.sent[0]?.text).toContain("due on 31 December 2027");
    });

    it("leaves out an email queued more than 14 days ago", async () => {
      await plan("annual", "2029-01-05T09:00:00Z", "2027-01-05T09:00:00Z");
      await queue("renewed", at("2028-01-05T09:00:00Z"));
      await sender.run(at("2028-01-20T10:00:00Z"));
      expect(mailer.sent).toHaveLength(0);
    });

    it("queues nothing for a plan ended by a lost dispute", async () => {
      await plan("monthly", "2028-01-20T09:00:00Z", "2027-12-20T09:00:00Z", "dispute_lost");
      await queue("cancelled", NOW);
      expect(await rows()).toEqual([]);
    });

    it("records a person with no address, and an address the provider refused", async () => {
      await plan("annual", "2028-01-15T09:00:00Z", "2027-01-15T09:00:00Z");
      identity.emails.delete(USER);
      expect(await sender.run(NOW)).toMatchObject({ noAddress: 1 });
      expect(await rows()).toEqual([["reminder", "2028-01-15", "no_address"]]);

      await ds.query(`TRUNCATE "plus_emails"`);
      identity.emails.set(USER, "person@example.invalid");
      mailer.failWith = new MailError("recipient_rejected", 422);
      expect(await newSender().run(NOW)).toMatchObject({ addressRejected: 1 });
      expect(await rows()).toEqual([["reminder", "2028-01-15", "address_rejected"]]);
    });

    it("tries again with the same key after the provider or Stripe did not answer", async () => {
      await plan("annual", "2028-01-15T09:00:00Z", "2027-01-15T09:00:00Z");
      findRenewal.mockRejectedValueOnce(new Error("boom"));
      expect(await sender.run(NOW)).toMatchObject({ failed: 1, errorKinds: ["Error"] });

      mailer.failWith = new MailError("unavailable", 503);
      expect(await sender.run(NOW)).toMatchObject({ failed: 1, stopped: null });
      expect(await rows()).toEqual([["reminder", "2028-01-15", "open"]]);

      mailer.failWith = new MailError("rejected", 401);
      expect(await sender.run(NOW)).toMatchObject({ stopped: "mail_rejected" });

      mailer.failWith = null;
      expect(await sender.run(NOW)).toMatchObject({ sent: 1 });
      expect(await rows()).toEqual([["reminder", "2028-01-15", "sent"]]);
    });

    it("emails nobody whose account is deleted", async () => {
      await plan("annual", "2028-01-15T09:00:00Z", "2027-01-15T09:00:00Z");
      await ds.query(
        `INSERT INTO "account_deletion_tombstones" ("subject_hash", "deleted_at", "expires_at") VALUES ($1, now(), $2)`,
        [tombstoneSubjectHash(tombstoneKey, USER), tombstoneExpiry(new Date())],
      );
      await sender.run(NOW);
      expect(mailer.sent).toHaveLength(0);
      expect(await rows()).toEqual([]);
    });

    it("stops at the run's limit and goes on at the next run", async () => {
      await plan("annual", "2028-01-15T09:00:00Z", "2027-01-15T09:00:00Z");
      expect(await sender.run(NOW, 0)).toMatchObject({ sent: 0 });
      expect(await sender.run(NOW)).toMatchObject({ sent: 1 });
    });
  },
);
