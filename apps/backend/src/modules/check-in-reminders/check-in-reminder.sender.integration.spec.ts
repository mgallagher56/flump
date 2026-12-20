import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { DataSource } from "typeorm";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vite-plus/test";
import { cliDataSourceOptions } from "../../data-source.options";
import { InMemoryIdentityAdapter } from "../../identity/identity.adapter";
import { InMemoryMailer, MailError } from "../../mail/mailer";
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { discoverMigrations } from "../../testing/discoverMigrations";
import { must } from "../../testing/must";
import { tombstoneExpiry, tombstoneSubjectHash } from "../privacy/tombstone-key";
import { lockUserData } from "../privacy/user-data-lock";
import {
  CHECK_IN_REMINDER_LIMITS,
  checkInReminderIdempotencyKey,
  CheckInReminderSender,
} from "./check-in-reminder.sender";

// Check-in reminders against real Postgres: who is due, one email per person and London month,
// the outcomes, and skipping erased and locked accounts. Same throwaway-database rules as
// migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:5432/flump_test \
//     bunx vitest run src/modules/check-in-reminders/check-in-reminder.sender.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const run = String(Date.now());
const user = (name: string) => ["user", "reminder", name, run].join("_");
const A = user("a");
const B = user("b");
const C = user("c");
/** Sunday 20 December 2026, 10:00 in London (GMT, so 10:00 UTC). */
const NOW = new Date("2026-12-20T10:00:00Z");
const WEB_ORIGIN = "https://app.example.invalid";

describe.skipIf(resolveDbTestMode(process.env) === "skip")(
  "check-in reminder sender (real Postgres)",
  () => {
    let ds: DataSource;
    let identity: InMemoryIdentityAdapter;
    let mailer: InMemoryMailer;
    let checkInOpen: Set<string> | null;
    let sleep: ReturnType<typeof vi.fn<(ms: number) => Promise<void>>>;
    let sender: CheckInReminderSender;
    const tombstoneKey = randomBytes(32).toString("hex");
    const saved = {
      key: process.env.DELETION_TOMBSTONE_KEY,
      origin: process.env.WEB_ORIGIN,
    };

    /** Opts a person in, by default the day before NOW, with a token built at runtime. */
    const optIn = async (userId: string, consentedAt = "2026-12-19T10:00:00Z") => {
      const token = `tok_${userId}_${randomBytes(4).toString("hex")}`;
      await ds.query(
        `INSERT INTO "check_in_reminder_consents"
           ("user_id", "opted_in", "consented_at", "consent_version", "unsubscribe_token")
         VALUES ($1, true, $2, 'check-in-reminders-1', $3)`,
        [userId, consentedAt, token],
      );
      return token;
    };
    const checkInDay = (userId: string, day: number | null) =>
      ds.query(
        `INSERT INTO "user_profiles" ("user_id", "check_in_day") VALUES ($1, $2)
         ON CONFLICT ("user_id") DO UPDATE SET "check_in_day" = EXCLUDED."check_in_day"`,
        [userId, day],
      );
    const checkIn = (userId: string, month: string, completed: boolean) =>
      ds.query(
        `INSERT INTO "snapshot_checkins" ("user_id", "month", "completed_at") VALUES ($1, $2, $3)`,
        [userId, month, completed ? NOW : null],
      );
    /** Each row as [user, month, outcome or open]. */
    const sendRows = async () =>
      (
        await ds.query<Array<{ user_id: string; month: string; outcome: string | null }>>(
          `SELECT "user_id", "month", "outcome" FROM "check_in_reminder_sends" ORDER BY "user_id"`,
        )
      ).map((r) => [r.user_id, r.month, r.outcome ?? "open"]);
    const tombstone = (userId: string) =>
      ds.query(
        `INSERT INTO "account_deletion_tombstones" ("subject_hash", "deleted_at", "expires_at") VALUES ($1, now(), $2)`,
        [tombstoneSubjectHash(tombstoneKey, userId), tombstoneExpiry(NOW)],
      );

    beforeAll(async () => {
      assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
      process.env.DELETION_TOMBSTONE_KEY = tombstoneKey;
      process.env.WEB_ORIGIN = WEB_ORIGIN;
      ds = new DataSource({
        ...cliDataSourceOptions({ NODE_ENV: "test", DATABASE_URL: TEST_DATABASE_URL }),
        migrations: await discoverMigrations(),
        synchronize: false,
        migrationsRun: false,
      });
      await ds.initialize();
      await ds.query("DROP SCHEMA public CASCADE");
      await ds.query("CREATE SCHEMA public");
      await ds.query('CREATE EXTENSION IF NOT EXISTS "uuid-ossp"');
      await ds.runMigrations();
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
        `TRUNCATE "check_in_reminder_consents", "check_in_reminder_sends", "snapshot_checkins",
           "account_deletion_tombstones"`,
      );
      await ds.query(`DELETE FROM "user_profiles"`);
      identity = new InMemoryIdentityAdapter();
      for (const id of [A, B, C]) {
        identity.emails.set(id, `${id}@example.invalid`);
      }
      mailer = new InMemoryMailer();
      checkInOpen = null;
      sleep = vi.fn<(ms: number) => Promise<void>>(async () => undefined);
      sender = new CheckInReminderSender(
        ds,
        identity,
        mailer,
        { isEnabled: async (_key, userId) => checkInOpen === null || checkInOpen.has(userId) },
        { sleep },
      );
    });

    it("emails a person due once, with the link, the one-click headers and the month's key; a repeat sends nothing", async () => {
      const token = await optIn(A);

      const first = await sender.run(NOW);

      expect(first).toMatchObject({ sent: 1, noAddress: 0, failed: 0, stopped: null });
      expect(mailer.sent).toHaveLength(1);
      const [message] = mailer.sent;
      expect(message?.to).toBe(`${A}@example.invalid`);
      expect(message?.subject).toBe("Your monthly check-in");
      expect(message?.text).toContain("update your balances for December 2026");
      expect(message?.idempotencyKey).toBe(checkInReminderIdempotencyKey(A, "2026-12"));
      expect(message?.headers).toEqual({
        "List-Unsubscribe": `<${WEB_ORIGIN}/email/unsubscribe?token=${token}>`,
        "List-Unsubscribe-Post": "List-Unsubscribe=One-Click",
      });
      expect(await sendRows()).toEqual([[A, "2026-12", "sent"]]);

      expect(await sender.run(NOW)).toMatchObject({ sent: 0 });
      expect(mailer.sent).toHaveLength(1);
    });

    it("skips who is not due: day still ahead, check-in finished, opted in today, opted out", async () => {
      // A: day 21, today is the 20th. B: finished December's check-in. C: opted in this morning.
      await optIn(A);
      await checkInDay(A, 21);
      await optIn(B);
      await checkIn(B, "2026-12", true);
      await optIn(C, "2026-12-20T08:00:00Z");
      const D = user("d");
      await optIn(D);
      await ds.query(
        `UPDATE "check_in_reminder_consents" SET "opted_in" = false WHERE "user_id" = $1`,
        [D],
      );
      identity.emails.set(D, "d@example.invalid");

      expect(await sender.run(NOW)).toMatchObject({ sent: 0 });
      expect(mailer.sent).toEqual([]);
      expect(await sendRows()).toEqual([]);
    });

    it("emails on the day itself, after a started but unfinished check-in, and after an opt-in late yesterday in London", async () => {
      // A: day 20 is today. B: started December, not finished. C: opted in 23:30 on the 19th in
      // London (GMT), which is not today.
      await optIn(A);
      await checkInDay(A, 20);
      await optIn(B);
      await checkIn(B, "2026-12", false);
      await optIn(C, "2026-12-19T23:30:00Z");

      expect(await sender.run(NOW)).toMatchObject({ sent: 3 });
      expect(new Set(mailer.sent.map((m) => m.to))).toEqual(
        new Set([A, B, C].map((id) => `${id}@example.invalid`)),
      );
    });

    it("an opt-in at 00:30 BST counts as that London day, not the UTC one", async () => {
      // 23:30 UTC on 14 June is 00:30 on 15 June in London (BST): today, so no email on the 15th.
      await optIn(A, "2026-06-14T23:30:00Z");
      expect(await sender.run(new Date("2026-06-15T10:00:00Z"))).toMatchObject({ sent: 0 });
      // The day after it is due (no day chosen: the 1st has passed).
      expect(await sender.run(new Date("2026-06-16T10:00:00Z"))).toMatchObject({ sent: 1 });
    });

    it("a day the month lacks falls on its last day (31st in November is the 30th)", async () => {
      await optIn(A, "2026-11-01T10:00:00Z");
      await checkInDay(A, 31);
      expect(await sender.run(new Date("2026-11-29T10:00:00Z"))).toMatchObject({ sent: 0 });
      expect(await sender.run(new Date("2026-11-30T10:00:00Z"))).toMatchObject({ sent: 1 });
      expect(await sendRows()).toEqual([[A, "2026-11", "sent"]]);
    });

    it("records no address and a refused address, and sends the others", async () => {
      await optIn(A);
      await optIn(B);
      identity.emails.delete(A);

      expect(await sender.run(NOW)).toMatchObject({ sent: 1, noAddress: 1 });
      mailer.failWith = new MailError("recipient_rejected", 422);
      await optIn(C);
      expect(await sender.run(NOW)).toMatchObject({ sent: 0, addressRejected: 1 });
      expect(await sendRows()).toEqual([
        [A, "2026-12", "no_address"],
        [B, "2026-12", "sent"],
        [C, "2026-12", "address_rejected"],
      ]);
      // Closed rows are never tried again.
      mailer.failWith = null;
      expect(await sender.run(NOW)).toMatchObject({ sent: 0, noAddress: 0 });
    });

    it("stops the run when the provider refuses the send itself, and retries the open claim with the same key", async () => {
      await optIn(A);
      await optIn(B);
      mailer.failWith = new MailError("rejected", 403);

      const stopped = await sender.run(NOW);
      expect(stopped).toMatchObject({ sent: 0, failed: 1, stopped: "mail_rejected" });
      expect(stopped.errorKinds).toEqual(["rejected"]);
      // Only the first was tried; its claim stays open.
      expect(await sendRows()).toEqual([[A, "2026-12", "open"]]);

      mailer.failWith = null;
      expect(await sender.run(NOW)).toMatchObject({ sent: 2 });
      expect(mailer.sent.map((m) => m.idempotencyKey)).toEqual([
        checkInReminderIdempotencyKey(A, "2026-12"),
        checkInReminderIdempotencyKey(B, "2026-12"),
      ]);
    });

    it("leaves the claim open on a busy provider, to retry", async () => {
      await optIn(A);
      mailer.failWith = new MailError("unavailable", 503);
      expect(await sender.run(NOW)).toMatchObject({ failed: 1, stopped: null });
      expect(await sendRows()).toEqual([[A, "2026-12", "open"]]);
    });

    it("skips an erased account, one being erased or reset, and one the check-in is not open to", async () => {
      process.env.DELETION_TOMBSTONE_KEY = tombstoneKey;
      await optIn(A);
      await optIn(B);
      await optIn(C);
      await tombstone(A);
      checkInOpen = new Set([A, B]);
      const eraser = ds.createQueryRunner();
      await eraser.connect();
      await eraser.startTransaction();
      try {
        await lockUserData(eraser.manager, B);
        expect(await sender.run(NOW)).toMatchObject({ sent: 0 });
      } finally {
        await eraser.rollbackTransaction();
        await eraser.release();
      }
      expect(mailer.sent).toEqual([]);
      expect(await sendRows()).toEqual([]);

      // With the lock gone B is emailed; A stays erased and C's check-in stays closed.
      expect(await sender.run(NOW)).toMatchObject({ sent: 1 });
      expect(mailer.sent.map((m) => m.to)).toEqual([`${B}@example.invalid`]);
    });

    it("people whose attempts keep failing do not hold back those after them: the next run goes on after where the cap stopped", async () => {
      const D = user("d");
      for (const id of [A, B, C, D]) {
        await optIn(id);
      }
      identity.emails.set(D, `${D}@example.invalid`);
      // A's and B's lookups always fail.
      const lookup = identity.getUserContact.bind(identity);
      vi.spyOn(identity, "getUserContact").mockImplementation(async (userId) => {
        if (userId === A || userId === B) {
          throw new Error("lookup failed");
        }
        return lookup(userId);
      });
      const limits = { sendsPerRun: 2, pageSize: 2 };

      // The first run's two attempts go to A and B, and both fail.
      expect(await sender.run(NOW, limits)).toMatchObject({ sent: 0, failed: 2 });
      expect(mailer.sent).toEqual([]);

      // The next run starts after B, so C and D are emailed, not A and B again.
      expect(await sender.run(NOW, limits)).toMatchObject({ sent: 2, failed: 0 });
      expect(mailer.sent.map((m) => m.to)).toEqual([C, D].map((id) => `${id}@example.invalid`));

      // Then it comes round to A and B again, still open to retry.
      expect(await sender.run(NOW, limits)).toMatchObject({ sent: 0, failed: 2 });
      expect(await sendRows()).toEqual([
        [C, "2026-12", "sent"],
        [D, "2026-12", "sent"],
      ]);
    });

    it("waits between sends to keep to the provider's rate", async () => {
      await optIn(A);
      await optIn(B);
      await optIn(C);
      await sender.run(NOW);
      expect(sleep.mock.calls).toEqual([
        [CHECK_IN_REMINDER_LIMITS.sendIntervalMs],
        [CHECK_IN_REMINDER_LIMITS.sendIntervalMs],
      ]);
    });
  },
);
