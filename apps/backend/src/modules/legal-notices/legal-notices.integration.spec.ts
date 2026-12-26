import "reflect-metadata";
import { randomBytes } from "node:crypto";
import { legalPage } from "@flump/business-details/legal-pages";
import {
  BadGatewayException,
  BadRequestException,
  ConflictException,
  ServiceUnavailableException,
} from "@nestjs/common";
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
import { assertSafeTestDatabase } from "../../testing/assertSafeTestDatabase";
import { resolveDbTestMode } from "../../testing/dbTestMode";
import { must } from "../../testing/must";
import { tombstoneExpiry, tombstoneSubjectHash } from "../privacy/tombstone-key";
import { lockUserData } from "../privacy/user-data-lock";
import {
  LEGAL_NOTICE_LIMITS,
  legalNoticeIdempotencyKey,
  LegalNoticesService,
} from "./legal-notices.service";

// Legal change emails against real Postgres: who is pending, one email per person and version,
// skipping erased and locked accounts, pacing and the batch limit. Same throwaway-database rules
// as migrations.integration.spec.ts (this suite DROPs the public schema):
//   TEST_DATABASE_URL=postgres://postgres:postgres@localhost:56441/flump_mail_test \
//     bunx vitest run src/modules/legal-notices/legal-notices.integration.spec.ts
const TEST_DATABASE_URL = process.env.TEST_DATABASE_URL;
const run = String(Date.now());
const user = (name: string) => ["user", "notice", name, run].join("_");
const A = user("a");
const B = user("b");
const C = user("c");
/** Before terms 0.14 and privacy 0.26 (both 12 January 2027), the newest, apply. */
const NOW = new Date("2026-12-20T10:00:00Z");
const TERMS = legalPage("terms").history[0];
const PRIVACY = legalPage("privacy").history[0];

describe.skipIf(resolveDbTestMode(process.env) === "skip")("legal notices (real Postgres)", () => {
  let ds: DataSource;
  let identity: InMemoryIdentityAdapter;
  let mailer: InMemoryMailer;
  let sleep: ReturnType<typeof vi.fn<(ms: number) => Promise<void>>>;
  let service: LegalNoticesService;
  const tombstoneKey = randomBytes(32).toString("hex");
  const savedKey = process.env.DELETION_TOMBSTONE_KEY;

  const agree = (userId: string, terms: string, privacy: string) =>
    ds.query(
      `INSERT INTO "terms_acceptances" ("user_id", "terms_version", "privacy_notice_version") VALUES ($1, $2, $3)`,
      [userId, terms, privacy],
    );
  /** Each row as [user, document, version, state]: sent, open (claimed, not yet sent) or the skip. */
  const noticeRows = async () =>
    (
      await ds.query<
        Array<{
          user_id: string;
          document: string;
          version: string;
          sent: boolean;
          skipped_reason: string | null;
        }>
      >(
        `SELECT "user_id", "document", "version", "sent_at" IS NOT NULL AS "sent", "skipped_reason"
         FROM "legal_notices" ORDER BY "user_id"`,
      )
    ).map((r) => [
      r.user_id,
      r.document,
      r.version,
      r.sent ? "sent" : (r.skipped_reason ?? "open"),
    ]);
  /** A claim left open, as a crash between the send and the mark would leave it. */
  const openClaim = (userId: string) =>
    ds.query(
      `INSERT INTO "legal_notices" ("user_id", "document", "version") VALUES ($1, 'terms', '0.14')`,
      [userId],
    );
  const tombstone = (userId: string) =>
    ds.query(
      `INSERT INTO "account_deletion_tombstones" ("subject_hash", "deleted_at", "expires_at") VALUES ($1, now(), $2)`,
      [tombstoneSubjectHash(tombstoneKey, userId), tombstoneExpiry(NOW)],
    );

  beforeAll(async () => {
    assertSafeTestDatabase(must(TEST_DATABASE_URL, "TEST_DATABASE_URL"), process.env);
    process.env.DELETION_TOMBSTONE_KEY = tombstoneKey;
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
    process.env.DELETION_TOMBSTONE_KEY = savedKey;
    if (ds?.isInitialized) {
      await ds.destroy();
    }
  });

  beforeEach(async () => {
    await ds.query(`TRUNCATE "legal_notices", "terms_acceptances", "account_deletion_tombstones"`);
    identity = new InMemoryIdentityAdapter();
    mailer = new InMemoryMailer();
    sleep = vi.fn<(ms: number) => Promise<void>>(async () => undefined);
    service = new LegalNoticesService(ds, identity, mailer, { now: () => NOW, sleep });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it("counts on a dry run: agreed people, minus those emailed or already on this version", async () => {
    // A agreed to terms 0.1 and was shown privacy 0.7; B the same, twice; C already agreed to
    // terms 0.14 and was shown privacy 0.26 (the newest of each).
    await agree(A, "0.1", "0.7");
    await agree(B, "0.1", "0.7");
    await agree(B, "0.1", "0.6");
    await agree(C, TERMS?.version ?? "", PRIVACY?.version ?? "");
    identity.emails.set(A, "a@example.invalid");

    const terms = await service.run({ document: "terms", dryRun: true });
    expect(terms).toEqual({
      document: "terms",
      version: "0.14",
      effectiveFrom: "2027-01-12",
      summary:
        'Names the company that runs Flump, Flump Tech Ltd, and its address. Removes the lifetime option from Flump Plus, which is now monthly or annual only. Adds Group expenses, a record of what a group spends, which is free to use on every plan. Flump never holds or moves the money. Adds Flump Plus for two, one plan that covers you and one other person, each with your own account. The two accounts share the payment and nothing else. Removes the line that said you need an invite to create an account. Removes AI answers, which Flump does not offer. Version 0.4 had added them. Adds that any AI app you approve can propose changes. There is no separate switch for it any more. Nothing is saved until you save it in Flump. Adds sharing a household with one other person, where each of you chooses what the other can see and either of you can leave at any time. Adds view-only access, where you can let someone such as your accountant look at parts of your finances for a set time, and stop it whenever you like. Removes the lines that said Flump is in a test phase, and the word "preview" from the AI connection and Group expenses. If we close Flump, we will email you at least 30 days before. Adds the reminders we email before some Flump Plus payments. Adds a new 14 days to change your mind, with a full refund, each time an annual plan renews.',
      mailConfigured: true,
      dryRun: true,
      pending: 2,
      sent: 0,
      skipped: 0,
      failed: 0,
      remaining: 2,
    });
    // A and B were shown 0.7 or older; C was shown 0.26.
    expect(await service.run({ document: "privacy", dryRun: true })).toMatchObject({
      version: "0.26",
      // 0.19 to 0.26 all apply from 12 January 2027, so the email says each change.
      summary: expect.stringMatching(
        /^Adds past pay\. .* Adds sharing a household with one other person: what we hold, what each of you can see, how to stop, how long we keep it and what a copy of your data leaves out\. Our phone app can now also give RevenueCat your account reference from the screens for setting up with an AI app, not only from Settings\. It still does so only when you choose to see the plans or restore purchases\. Adds view-only access: what we hold when you let someone look at your figures, what they can see, how to stop it, how long we keep it, and a section for the person given access\. Removes the line that said Flump is in a test phase, and the word "preview" from three headings\. What we hold and how we use it stay the same\. Adds the advert that brought you\. If you come from one of our adverts and create an account, we save the advert's name with it, unless you reject that when we ask\. You can remove it in Settings\. Adds the emails we send about a Flump Plus plan you pay for on the web, and the record we keep of them\. Says that an AI app you connect can read your past pay, or the expense groups you are in, if you share them with it\. It gets other people's names only if you also turn on Show names and details\.$/,
      ),
      pending: 2,
    });
    expect(mailer.sent).toEqual([]);
    expect(await noticeRows()).toEqual([]);
  });

  it("emails each person with an address once, records it, and a repeat sends nothing", async () => {
    await agree(A, "0.1", "0.7");
    await agree(B, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");

    const first = await service.run({ document: "terms", dryRun: false });
    // A sent; B has no address at WorkOS, so is recorded as skipped and leaves the count.
    expect(first).toMatchObject({ pending: 2, sent: 1, skipped: 1, failed: 0, remaining: 0 });
    expect(await noticeRows()).toEqual([
      [A, "terms", "0.14", "sent"],
      [B, "terms", "0.14", "no_address"],
    ]);
    expect(mailer.sent).toHaveLength(1);
    const [message] = mailer.sent;
    expect(message?.to).toBe("a@example.invalid");
    expect(message?.subject).toBe("Changes to Flump's terms");
    expect(message?.text).toContain("Version 0.14 applies from 12 January 2027.");
    expect(message?.text).not.toContain("a@example.invalid");
    expect(message?.idempotencyKey).toBe(legalNoticeIdempotencyKey("terms", "0.14", A));
    expect(message?.idempotencyKey).not.toContain(A);

    const lookup = vi.spyOn(identity, "getUserContact");
    const again = await service.run({ document: "terms", dryRun: false });
    // Nobody is left, so WorkOS is not asked again.
    expect(again).toMatchObject({ pending: 0, sent: 0, skipped: 0, remaining: 0 });
    expect(lookup).not.toHaveBeenCalled();
    expect(mailer.sent).toHaveLength(1);
  });

  it("skips an erased account (tombstone) and one whose erasure holds the user-data lock", async () => {
    await agree(A, "0.1", "0.7");
    await agree(B, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    identity.emails.set(B, "b@example.invalid");
    await tombstone(A);
    // B's erasure is running: it holds the exclusive lock in its own transaction.
    const eraser = ds.createQueryRunner();
    await eraser.connect();
    await eraser.startTransaction();
    try {
      await lockUserData(eraser.manager, B);
      const result = await service.run({ document: "terms", dryRun: false });
      expect(result).toMatchObject({ sent: 0, skipped: 2, failed: 0, remaining: 2 });
    } finally {
      await eraser.rollbackTransaction();
      await eraser.release();
    }
    expect(mailer.sent).toEqual([]);
    expect(await noticeRows()).toEqual([]);

    // Once the lock is gone B is emailed; A stays skipped.
    const after = await service.run({ document: "terms", dryRun: false });
    expect(after).toMatchObject({ sent: 1, skipped: 1 });
    expect(mailer.sent.map((m) => m.to)).toEqual(["b@example.invalid"]);
  });

  it("stops the batch at the first rate limit, leaving that person's claim open", async () => {
    await agree(A, "0.1", "0.7");
    await agree(B, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    identity.emails.set(B, "b@example.invalid");
    mailer.failWith = new MailError("rate_limited", 429);
    const send = vi.spyOn(mailer, "send");

    const result = await service.run({ document: "terms", dryRun: false });

    expect(result).toMatchObject({ sent: 0, skipped: 0, failed: 1, remaining: 2 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(await noticeRows()).toEqual([[A, "terms", "0.14", "open"]]);
  });

  it("records a refused address as failed, leaves it out of the count, and carries on", async () => {
    await agree(A, "0.1", "0.7");
    await agree(B, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    identity.emails.set(B, "b@example.invalid");
    const realSend = mailer.send.bind(mailer);
    vi.spyOn(mailer, "send")
      .mockRejectedValueOnce(new MailError("recipient_rejected", 422))
      .mockImplementation(realSend);

    const result = await service.run({ document: "terms", dryRun: false });

    // Pending people are read in user id order: A first (refused), then B.
    expect(result).toMatchObject({ sent: 1, failed: 1, remaining: 0 });
    expect(await noticeRows()).toEqual([
      [A, "terms", "0.14", "address_rejected"],
      [B, "terms", "0.14", "sent"],
    ]);
  });

  it("stops the batch with 502 mail_rejected when the provider refuses the send itself", async () => {
    await agree(A, "0.1", "0.7");
    await agree(B, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    identity.emails.set(B, "b@example.invalid");
    mailer.failWith = new MailError("rejected", 403);
    const send = vi.spyOn(mailer, "send");

    const error = await service.run({ document: "terms", dryRun: false }).then(
      () => null,
      (error_: unknown) => error_,
    );

    expect(error).toBeInstanceOf(BadGatewayException);
    expect(error instanceof BadGatewayException ? error.getResponse() : null).toMatchObject({
      code: "mail_rejected",
    });
    // One call to Resend, not one per person; A's claim stays open for the next send.
    expect(send).toHaveBeenCalledTimes(1);
    expect(await noticeRows()).toEqual([[A, "terms", "0.14", "open"]]);

    mailer.failWith = null;
    expect(await service.run({ document: "terms", dryRun: false })).toMatchObject({
      sent: 2,
      remaining: 0,
    });
  });

  it("holds no transaction across the send: the user-data lock is free while Resend is called", async () => {
    await agree(A, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    const realSend = mailer.send.bind(mailer);
    let erasureCouldLock = false;
    vi.spyOn(mailer, "send").mockImplementation(async (message) => {
      // An erasure starting now takes the exclusive lock at once (lock_timeout would fail it if a
      // send held the shared lock) and sees the open claim.
      const eraser = ds.createQueryRunner();
      await eraser.connect();
      await eraser.startTransaction();
      try {
        await eraser.query("SET LOCAL lock_timeout = '200ms'");
        await lockUserData(eraser.manager, A);
        erasureCouldLock = true;
      } finally {
        await eraser.rollbackTransaction();
        await eraser.release();
      }
      expect(await noticeRows()).toEqual([[A, "terms", "0.14", "open"]]);
      return realSend(message);
    });

    await service.run({ document: "terms", dryRun: false });

    expect(erasureCouldLock).toBe(true);
    expect(await noticeRows()).toEqual([[A, "terms", "0.14", "sent"]]);
  });

  it("retries an open claim left by a crash with the same Idempotency-Key, sending nothing new", async () => {
    await agree(A, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    const key = legalNoticeIdempotencyKey("terms", "0.14", A);
    // The crash: Resend took the email, then the process died before marking the row sent.
    await openClaim(A);
    await mailer.send({
      to: "a@example.invalid",
      subject: "s",
      text: "t",
      html: "h",
      idempotencyKey: key,
    });
    const send = vi.spyOn(mailer, "send");

    expect((await service.run({ document: "terms", dryRun: true })).pending).toBe(1);
    const result = await service.run({ document: "terms", dryRun: false });

    expect(result).toMatchObject({ pending: 1, sent: 1, remaining: 0 });
    expect(send).toHaveBeenCalledTimes(1);
    expect(send.mock.calls[0]?.[0].idempotencyKey).toBe(key);
    // The provider saw the key again and sent nothing new.
    expect(mailer.sent).toHaveLength(1);
    expect(await noticeRows()).toEqual([[A, "terms", "0.14", "sent"]]);
  });

  it("retries a send that failed after the claim, keeping the claim open until it goes", async () => {
    await agree(A, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    mailer.failWith = new MailError("unavailable");

    expect(await service.run({ document: "terms", dryRun: false })).toMatchObject({
      sent: 0,
      failed: 1,
      remaining: 1,
    });
    expect(await noticeRows()).toEqual([[A, "terms", "0.14", "open"]]);

    mailer.failWith = null;
    expect(await service.run({ document: "terms", dryRun: false })).toMatchObject({
      sent: 1,
      remaining: 0,
    });
    expect(mailer.sent.map((m) => m.idempotencyKey)).toEqual([
      legalNoticeIdempotencyKey("terms", "0.14", A),
    ]);
  });

  it("re-checks the tombstone before retrying an open claim, and never sends to an erased account", async () => {
    await agree(A, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    await openClaim(A);
    await tombstone(A);

    const result = await service.run({ document: "terms", dryRun: false });

    expect(result).toMatchObject({ sent: 0, skipped: 1 });
    expect(mailer.sent).toEqual([]);
  });

  it("does not write back a row an erasure deleted while the email was being sent", async () => {
    await agree(A, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    const realSend = mailer.send.bind(mailer);
    vi.spyOn(mailer, "send").mockImplementation(async (message) => {
      // The erasure runs during the send: it deletes the open claim with the rest of the account.
      await ds.query(`DELETE FROM "legal_notices" WHERE "user_id" = $1`, [A]);
      await ds.query(`DELETE FROM "terms_acceptances" WHERE "user_id" = $1`, [A]);
      await tombstone(A);
      return realSend(message);
    });

    await service.run({ document: "terms", dryRun: false });

    expect(await noticeRows()).toEqual([]);
  });

  it("sends at most one batch per call, paced, and the next call carries on", async () => {
    const people = Array.from({ length: LEGAL_NOTICE_LIMITS.sendsPerBatch + 2 }, (_, i) =>
      user(`p${String(i).padStart(2, "0")}`),
    );
    for (const person of people) {
      await agree(person, "0.1", "0.7");
      identity.emails.set(person, `${person}@example.invalid`);
    }

    const first = await service.run({ document: "terms", dryRun: false });
    // 22 pending, 20 a batch: 20 sent, 2 left; 19 waits of 600 ms between the 20 sends.
    expect(first).toMatchObject({ pending: 22, sent: 20, remaining: 2 });
    expect(sleep).toHaveBeenCalledTimes(19);
    expect(sleep).toHaveBeenCalledWith(600);

    const second = await service.run({ document: "terms", dryRun: false });
    expect(second).toMatchObject({ pending: 2, sent: 2, remaining: 0 });
    expect(new Set(mailer.sent.map((m) => m.to)).size).toBe(22);
  });

  it("stops a batch when its time budget runs out", async () => {
    await agree(A, "0.1", "0.7");
    await agree(B, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    identity.emails.set(B, "b@example.invalid");
    let clock = NOW.getTime();
    service = new LegalNoticesService(ds, identity, mailer, {
      now: () => new Date(clock),
      sleep: async (ms) => {
        // Each wait takes the whole budget, so the second person is left for the next call.
        clock += ms + LEGAL_NOTICE_LIMITS.batchBudgetMs;
      },
    });
    const result = await service.run({ document: "terms", dryRun: false });
    expect(result).toMatchObject({ sent: 1, remaining: 1 });
  });

  it("refuses a real send while email is off (503) but still counts on a dry run", async () => {
    await agree(A, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    service = new LegalNoticesService(ds, identity, new DisabledMailer(), {
      now: () => NOW,
      sleep,
    });

    expect(await service.run({ document: "terms", dryRun: true })).toMatchObject({
      mailConfigured: false,
      pending: 1,
    });
    const error = await service.run({ document: "terms", dryRun: false }).then(
      () => null,
      (error_: unknown) => error_,
    );
    expect(error).toBeInstanceOf(ServiceUnavailableException);
    expect(error instanceof ServiceUnavailableException ? error.getResponse() : null).toMatchObject(
      { code: "mail_not_configured" },
    );
    expect(await noticeRows()).toEqual([]);
  });

  it("refuses to send a version with no change summary (409), and a body that fails the schema (400)", async () => {
    await agree(A, "0.1", "0.7");
    identity.emails.set(A, "a@example.invalid");
    // Every newest version has a summary today, so the lookup is stubbed to give terms none.
    const lookup = vi.fn<(document: string, version: string) => string | undefined>(
      () => undefined,
    );
    service = new LegalNoticesService(ds, identity, mailer, { now: () => NOW, sleep }, lookup);
    expect(await service.run({ document: "terms", dryRun: true })).toMatchObject({
      version: "0.14",
      summary: null,
      pending: 1,
    });
    expect(lookup).toHaveBeenCalledWith("terms", "0.14");
    const error = await service.run({ document: "terms", dryRun: false }).then(
      () => null,
      (error_: unknown) => error_,
    );
    expect(error).toBeInstanceOf(ConflictException);
    expect(error instanceof ConflictException ? error.getResponse() : null).toMatchObject({
      code: "notice_not_ready",
      message: "This version has no change summary to send.",
    });
    expect(await noticeRows()).toEqual([]);
    for (const body of [
      {},
      { document: "cookies", dryRun: true },
      { document: "terms" },
      { document: "terms", dryRun: true, userId: A },
    ]) {
      await expect(service.run(body), JSON.stringify(body)).rejects.toBeInstanceOf(
        BadRequestException,
      );
    }
    expect(mailer.sent).toEqual([]);
  });
});
